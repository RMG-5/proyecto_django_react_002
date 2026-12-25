import io
from datetime import datetime

from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import Router
from ninja.errors import HttpError
from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from . import services
from .models import (
    AdeudoTrabajador,
    DetalleKit,
    HistorialMovimientoLog,
    Insumo,
    ItemUnico,
    Kit,
    OrdenMovimiento,
    ResguardoActual,
    StockConsumible,
    Usuario,
)
from .schemas import (
    AdeudoOut,
    EntradaConsumibleIn,
    ErrorOut,
    HistorialLogOut,
    InsumoIn,
    InsumoOut,
    ItemUnicoIn,
    ItemUnicoOut,
    ItemUnicoUpdateIn,
    KitIn,
    KitOut,
    OrdenOficinaOut,
    RechazarOrdenIn,
    SaldarAdeudoIn,
    StockConsumibleOut,
    UsuarioAdminOut,
    UsuarioCreateIn,
    UsuarioUpdateIn,
)

router = Router()


def solo_admin(request):
    """Verifica que el usuario autenticado sea administrador de oficina o superusuario."""
    if request.auth.rol != Usuario.Rol.ADMINISTRADOR and not request.auth.is_superuser:
        raise HttpError(403, "Acceso exclusivo para administradores de oficina.")


# ==========================================
#   Gestión de Personal
# ==========================================


@router.get("/usuarios", response=list[UsuarioAdminOut], tags=["Oficina - Personal"])
def listar_usuarios_oficina(
    request,
    rol: str | None = None,
    solo_activos: bool | None = None,
    buscar: str | None = None,
):
    solo_admin(request)
    qs = Usuario.objects.filter(is_superuser=False)
    if solo_activos is not None:
        qs = qs.filter(is_active=solo_activos)
    if rol:
        qs = qs.filter(rol=rol)
    if buscar:
        qs = qs.filter(
            Q(username__icontains=buscar)
            | Q(first_name__icontains=buscar)
            | Q(last_name__icontains=buscar)
            | Q(numero_empleado__icontains=buscar)
        )
    return qs.order_by("-is_active", "first_name", "username")


@router.post(
    "/usuarios",
    response={201: UsuarioAdminOut, 400: ErrorOut},
    tags=["Oficina - Personal"],
)
def crear_usuario_oficina(request, payload: UsuarioCreateIn):
    solo_admin(request)
    username_limpio = payload.username.strip().lower()

    validador_user = UnicodeUsernameValidator()
    try:
        validador_user(username_limpio)
    except DjangoValidationError as e:
        return 400, {"detail": f"Nombre de usuario inválido: {', '.join(e.messages)}"}

    if Usuario.objects.filter(username__iexact=username_limpio).exists():
        return 400, {
            "detail": f"El nombre de usuario '{username_limpio}' ya está en uso."
        }

    if (
        payload.numero_empleado
        and Usuario.objects.filter(numero_empleado=payload.numero_empleado).exists()
    ):
        return 400, {
            "detail": f"El número de empleado '{payload.numero_empleado}' ya existe."
        }

    usuario = Usuario(
        username=username_limpio,
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        email=payload.email.strip(),
        rol=payload.rol,
        telefono=payload.telefono,
        numero_empleado=payload.numero_empleado or None,
        is_active=True,
    )

    try:
        validate_password(payload.password, user=usuario)
    except DjangoValidationError as e:
        return 400, {"detail": " ".join(e.messages)}

    usuario.password = make_password(payload.password)
    usuario.save()
    return 201, usuario


@router.api_operation(
    ["PUT", "PATCH"],
    "/usuarios/{usuario_id}",
    response={200: UsuarioAdminOut, 400: ErrorOut},
    tags=["Oficina - Personal"],
)
def actualizar_usuario_oficina(request, usuario_id: int, payload: UsuarioUpdateIn):
    """Actualiza los datos de un trabajador, incluyendo su contraseña si se proporciona."""
    solo_admin(request)
    usuario = get_object_or_404(Usuario, id=usuario_id)
    datos = payload.dict(exclude_unset=True)

    nuevo_num = datos.get("numero_empleado")
    if (
        nuevo_num
        and Usuario.objects.filter(numero_empleado=nuevo_num)
        .exclude(id=usuario_id)
        .exists()
    ):
        return 400, {
            "detail": f"El número de empleado '{nuevo_num}' pertenece a otro usuario."
        }

    if "numero_empleado" in datos and not datos["numero_empleado"]:
        datos["numero_empleado"] = None

    nueva_clave = datos.pop("password", None)
    for attr, value in datos.items():
        if value is not None:
            setattr(usuario, attr, value)

    if nueva_clave and nueva_clave.strip():
        try:
            validate_password(nueva_clave.strip(), user=usuario)
        except DjangoValidationError as e:
            return 400, {"detail": " ".join(e.messages)}
        usuario.password = make_password(nueva_clave.strip())

    usuario.save()
    return 200, usuario


@router.post(
    "/usuarios/{trabajador_id}/baja",
    response={200: list[AdeudoOut], 400: ErrorOut},
    tags=["Oficina - Personal"],
)
def dar_baja_trabajador(request, trabajador_id: int):
    """Desactiva al trabajador y convierte sus resguardos no devueltos en adeudos."""
    solo_admin(request)
    try:
        adeudos = services.procesar_baja_trabajador(
            trabajador_id=trabajador_id,
            almacenista=request.auth,
        )
        return 200, adeudos
    except DjangoValidationError as e:
        return 400, {"detail": e.message}


@router.post(
    "/usuarios/{usuario_id}/reactivar",
    response=UsuarioAdminOut,
    tags=["Oficina - Personal"],
)
def reactivar_usuario_oficina(request, usuario_id: int):
    """Reactiva un trabajador previamente dado de baja."""
    solo_admin(request)
    usuario = get_object_or_404(Usuario, id=usuario_id)
    usuario.is_active = True
    usuario.save()
    return usuario


# ==========================================
#   Catálogo de Insumos y Kits
# ==========================================


@router.get("/insumos", response=list[InsumoOut], tags=["Oficina - Catálogos"])
def listar_insumos_oficina(
    request, solo_activos: bool = True, categoria: str | None = None
):
    """Lista todos los insumos y herramientas para gestión administrativa."""
    solo_admin(request)
    qs = (
        Insumo.objects.select_related("stock_consumible")
        .prefetch_related("items_unicos")
        .all()
    )
    if solo_activos:
        qs = qs.filter(activo=True)
    if categoria:
        qs = qs.filter(categoria=categoria)
    return qs.order_by("-activo", "nombre")


@router.post(
    "/insumos", response={201: InsumoOut, 400: ErrorOut}, tags=["Oficina - Catálogos"]
)
@transaction.atomic
def crear_insumo(request, payload: InsumoIn):
    """Crea un nuevo insumo o herramienta en el catálogo."""
    solo_admin(request)
    insumo = Insumo.objects.create(creado_por=request.auth, **payload.dict())
    if insumo.tipo_control == Insumo.TipoControl.CANTIDAD:
        StockConsumible.objects.create(
            creado_por=request.auth, insumo=insumo, cantidad_disponible=0
        )
    return 201, insumo


@router.api_operation(
    ["PUT", "PATCH"],
    "/insumos/{insumo_id}",
    response=InsumoOut,
    tags=["Oficina - Catálogos"],
)
def actualizar_insumo(request, insumo_id: int, payload: InsumoIn):
    """Actualiza los datos de un insumo o herramienta."""
    solo_admin(request)
    insumo = get_object_or_404(Insumo, id=insumo_id)
    for attr, value in payload.dict(exclude_unset=True).items():
        setattr(insumo, attr, value)
    insumo.modificado_por = request.auth
    insumo.save()
    return insumo


@router.delete(
    "/insumos/{insumo_id}", response={204: None}, tags=["Oficina - Catálogos"]
)
def desactivar_insumo(request, insumo_id: int):
    """Borrado lógico (soft-delete) para no romper el historial de movimientos."""
    solo_admin(request)
    insumo = get_object_or_404(Insumo, id=insumo_id)
    insumo.activo = False
    insumo.modificado_por = request.auth
    insumo.save()
    return 204, None


@router.post(
    "/insumos/{insumo_id}/reactivar",
    response=InsumoOut,
    tags=["Oficina - Catálogos"],
)
def reactivar_insumo(request, insumo_id: int):
    """Reactiva un insumo previamente desactivado."""
    solo_admin(request)
    insumo = get_object_or_404(Insumo, id=insumo_id)
    insumo.activo = True
    insumo.modificado_por = request.auth
    insumo.save()
    return insumo


@router.get("/kits", response=list[KitOut], tags=["Oficina - Catálogos"])
def listar_kits_oficina(request):
    """Lista todos los kits activos para administración."""
    solo_admin(request)
    return (
        Kit.objects.filter(activo=True)
        .prefetch_related("items__insumo")
        .order_by("nombre")
    )


@router.post(
    "/kits", response={201: KitOut, 400: ErrorOut}, tags=["Oficina - Catálogos"]
)
@transaction.atomic
def crear_kit(request, payload: KitIn):
    """Crea un nuevo kit predefinido evitando nombres duplicados."""
    solo_admin(request)
    nombre_limpio = payload.nombre.strip()
    if Kit.objects.filter(nombre__iexact=nombre_limpio).exists():
        return 400, {
            "detail": f"Ya existe un Kit registrado con el nombre '{nombre_limpio}'."
        }

    kit = Kit.objects.create(
        creado_por=request.auth,
        nombre=nombre_limpio,
        descripcion=payload.descripcion.strip(),
        activo=payload.activo,
    )
    for item in payload.items:
        DetalleKit.objects.create(
            kit=kit, insumo_id=item.insumo_id, cantidad=item.cantidad
        )
    return 201, kit


@router.api_operation(
    ["PUT", "PATCH"],
    "/kits/{kit_id}",
    response={200: KitOut, 400: ErrorOut},
    tags=["Oficina - Catálogos"],
)
@transaction.atomic
def actualizar_kit(request, kit_id: int, payload: KitIn):
    """Actualiza los datos de un kit verificando unicidad de nombre."""
    solo_admin(request)
    kit = get_object_or_404(Kit, id=kit_id)
    nombre_limpio = payload.nombre.strip()

    if Kit.objects.filter(nombre__iexact=nombre_limpio).exclude(id=kit_id).exists():
        return 400, {"detail": f"Ya existe otro Kit con el nombre '{nombre_limpio}'."}

    kit.nombre = nombre_limpio
    kit.descripcion = payload.descripcion.strip()
    kit.activo = payload.activo
    kit.modificado_por = request.auth
    kit.save()

    kit.items.all().delete()
    for item in payload.items:
        DetalleKit.objects.create(
            kit=kit, insumo_id=item.insumo_id, cantidad=item.cantidad
        )
    return 200, kit


@router.delete("/kits/{kit_id}", response={204: None}, tags=["Oficina - Catálogos"])
def eliminar_kit(request, kit_id: int):
    """Elimina físicamente un Kit."""
    solo_admin(request)
    kit = get_object_or_404(Kit, id=kit_id)
    kit.delete()
    return 204, None


# ==========================================
#  Inventario Físico
# ==========================================


@router.get("/items-unicos", response=list[ItemUnicoOut], tags=["Oficina - Inventario"])
def listar_items_unicos(
    request, insumo_id: int | None = None, estatus: str | None = None
):
    """Lista todas las herramientas seriadas."""
    solo_admin(request)
    qs = ItemUnico.objects.select_related("insumo").all()
    if insumo_id:
        qs = qs.filter(insumo_id=insumo_id)
    if estatus:
        qs = qs.filter(estatus_ubicacion=estatus)
    return qs.order_by("-fecha_creacion")


@router.post(
    "/items-unicos",
    response={201: ItemUnicoOut, 400: ErrorOut},
    tags=["Oficina - Inventario"],
)
def registrar_item_unico(request, payload: ItemUnicoIn):
    """Registra una nueva herramienta con número de serie."""
    solo_admin(request)
    insumo = get_object_or_404(Insumo, id=payload.insumo_id)
    if insumo.tipo_control != Insumo.TipoControl.SERIE:
        return 400, {
            "detail": "Este insumo se controla por cantidad, no por número de serie."
        }
    if ItemUnico.objects.filter(numero_serie=payload.numero_serie).exists():
        return 400, {
            "detail": f"El número de serie '{payload.numero_serie}' ya existe en el sistema."
        }

    item = ItemUnico.objects.create(creado_por=request.auth, **payload.dict())
    return 201, item


@router.api_operation(
    ["PUT", "PATCH"],
    "/items-unicos/{item_id}",
    response=ItemUnicoOut,
    tags=["Oficina - Inventario"],
)
def actualizar_item_unico(request, item_id: int, payload: ItemUnicoUpdateIn):
    """Permite enviar a reparación, dar de baja o actualizar estado físico."""
    solo_admin(request)
    item = get_object_or_404(ItemUnico, id=item_id)
    for attr, value in payload.dict(exclude_unset=True).items():
        setattr(item, attr, value)
    item.modificado_por = request.auth
    item.save()
    return item


@router.get(
    "/stocks-consumibles",
    response=list[StockConsumibleOut],
    tags=["Oficina - Inventario"],
)
def listar_stocks_consumibles(request, solo_con_existencia: bool = True):
    """Lista existencias por volumen (consumibles/EPP)."""
    solo_admin(request)
    qs = StockConsumible.objects.select_related("insumo").filter(insumo__activo=True)
    if solo_con_existencia:
        qs = qs.filter(cantidad_disponible__gt=0)
    return qs.order_by("insumo__nombre")


@router.post(
    "/consumibles/entrada",
    response={200: InsumoOut, 400: ErrorOut},
    tags=["Oficina - Inventario"],
)
@transaction.atomic
def registrar_entrada_consumible(request, payload: EntradaConsumibleIn):
    """Registra la entrada de consumibles al almacén."""
    solo_admin(request)
    insumo = get_object_or_404(Insumo, id=payload.insumo_id)
    if insumo.tipo_control != Insumo.TipoControl.CANTIDAD:
        return 400, {
            "detail": "Este insumo requiere registro individual por número de serie."
        }
    if payload.cantidad_sumar <= 0:
        return 400, {"detail": "La cantidad a ingresar debe ser mayor a cero."}

    stock, _ = StockConsumible.objects.select_for_update().get_or_create(insumo=insumo)
    stock.cantidad_disponible += payload.cantidad_sumar
    if payload.fecha_ultima_compra:
        stock.fecha_ultima_compra = payload.fecha_ultima_compra
    if payload.precio_ultima_compra is not None:
        stock.precio_ultima_compra = payload.precio_ultima_compra
    stock.modificado_por = request.auth
    stock.save()
    return 200, insumo


# ==========================================
#  Órdenes y Adeudos
# ==========================================


@router.get(
    "/ordenes", response=list[OrdenOficinaOut], tags=["Oficina - Órdenes y Adeudos"]
)
def listar_todas_ordenes(
    request, estatus: str | None = None, tipo_movimiento: str | None = None
):
    """Bandeja de solicitudes e historial de órdenes para Oficina."""
    solo_admin(request)
    qs = (
        OrdenMovimiento.objects.select_related(
            "creado_por", "trabajador_origen", "trabajador_destino", "almacenista"
        )
        .prefetch_related("detalles__insumo", "detalles__item_unico")
        .all()
    )
    if estatus:
        qs = qs.filter(estatus=estatus)
    if tipo_movimiento:
        qs = qs.filter(tipo_movimiento=tipo_movimiento)
    return qs.order_by("-fecha_creacion")


@router.post(
    "/ordenes/{orden_id}/aprobar",
    response={200: OrdenOficinaOut, 400: ErrorOut},
    tags=["Oficina - Órdenes y Adeudos"],
)
def aprobar_orden_oficina(request, orden_id: int):
    """Oficina aprueba una solicitud creada por un trabajador verificando existencias."""
    solo_admin(request)
    orden = get_object_or_404(OrdenMovimiento, id=orden_id)
    if orden.estatus != OrdenMovimiento.EstatusOrden.PENDIENTE:
        return 400, {"detail": "Solo se pueden aprobar órdenes en estado Pendiente."}

    try:
        services._validar_disponibilidad_previa_orden(
            creado_por=request.auth,
            tipo_movimiento=orden.tipo_movimiento,
            trabajador_origen=orden.trabajador_origen,
            detalles_a_crear=list(orden.detalles.select_related("insumo").all()),
        )
    except DjangoValidationError as e:
        return 400, {"detail": e.message}

    orden.estatus = OrdenMovimiento.EstatusOrden.APROBADA
    orden.modificado_por = request.auth
    orden.save()
    return 200, orden


@router.post(
    "/ordenes/{orden_id}/rechazar",
    response={200: OrdenOficinaOut, 400: ErrorOut},
    tags=["Oficina - Órdenes y Adeudos"],
)
def rechazar_orden_oficina(request, orden_id: int, payload: RechazarOrdenIn):
    """Rechaza una solicitud pendiente dejando constancia del motivo."""
    solo_admin(request)
    orden = get_object_or_404(OrdenMovimiento, id=orden_id)
    if orden.estatus != OrdenMovimiento.EstatusOrden.PENDIENTE:
        return 400, {"detail": "Solo se pueden rechazar órdenes en estado Pendiente."}

    orden.estatus = OrdenMovimiento.EstatusOrden.RECHAZADA
    orden.motivo = (
        f"{orden.motivo} | Rechazada por oficina: {payload.motivo_rechazo}".strip(" |")
    )
    orden.modificado_por = request.auth
    orden.save()
    return 200, orden


@router.get("/adeudos", response=list[AdeudoOut], tags=["Oficina - Órdenes y Adeudos"])
def listar_todos_adeudos(request, solo_pendientes: bool = True):
    """Lista todos los adeudos de trabajadores."""
    solo_admin(request)
    qs = AdeudoTrabajador.objects.select_related(
        "trabajador", "insumo", "item_unico"
    ).all()
    if solo_pendientes:
        qs = qs.filter(estatus_pago=AdeudoTrabajador.EstatusPago.PENDIENTE)
    return qs.order_by("-fecha_incidente")


@router.post(
    "/adeudos/{adeudo_id}/saldar",
    response=AdeudoOut,
    tags=["Oficina - Órdenes y Adeudos"],
)
def saldar_adeudo(request, adeudo_id: int, payload: SaldarAdeudoIn):
    """Marca un adeudo como pagado y quita automáticamente la alerta roja al trabajador."""
    solo_admin(request)
    adeudo = get_object_or_404(AdeudoTrabajador, id=adeudo_id)
    adeudo.estatus_pago = AdeudoTrabajador.EstatusPago.PAGADO
    adeudo.fecha_pago = timezone.now()
    adeudo.observaciones = (
        f"{adeudo.observaciones} | Saldado: {payload.observaciones}".strip(" |")
    )
    adeudo.modificado_por = request.auth
    adeudo.save()
    return adeudo


# ==========================================
#  Historial y Reportes Excel
# ==========================================


@router.get(
    "/historial",
    response=list[HistorialLogOut],
    tags=["Oficina - Auditoría y Reportes"],
)
def consultar_historial_movimientos(
    request,
    trabajador_id: int | None = None,
    insumo_id: int | None = None,
    tipo_accion: str | None = None,
):
    """Consulta la bitácora inmutable del sistema."""
    solo_admin(request)
    qs = HistorialMovimientoLog.objects.select_related(
        "almacenista", "usuario_origen", "usuario_destino", "insumo", "item_unico"
    ).all()

    if trabajador_id:
        qs = qs.filter(
            Q(usuario_origen_id=trabajador_id) | Q(usuario_destino_id=trabajador_id)
        )
    if insumo_id:
        qs = qs.filter(insumo_id=insumo_id)
    if tipo_accion:
        qs = qs.filter(tipo_accion=tipo_accion)
    return qs[:500]


# Estilos para el archivo Excel
HEADER_FONT = Font(bold=True, color="FFFFFF")
HEADER_FILL = PatternFill(start_color="1F4E78", end_color="1F4E78", fill_type="solid")
HEADER_ALIGN = Alignment(horizontal="center", vertical="center")
ALERTA_FILL = PatternFill(start_color="FFC7CE", end_color="FFC7CE", fill_type="solid")
ALERTA_FONT = Font(bold=True, color="9C0006")
FORMATO_MONEDA = '"$"#,##0.00'


def _crear_fila_encabezado(ws, titulos: list[str]) -> list[WriteOnlyCell]:
    """Envuelve los títulos en WriteOnlyCell para aplicarles el estilo de encabezado."""
    celdas = []
    for titulo in titulos:
        cell = WriteOnlyCell(ws, value=titulo)
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL
        cell.alignment = HEADER_ALIGN
        celdas.append(cell)
    return celdas


def _registrar_ancho(
    anchos: list[int], valores: list, col_moneda: int | None = None
) -> None:
    """Actualiza en tiempo real el ancho máximo de cada columna."""
    for idx, val in enumerate(valores):
        if val is not None:
            largo = len(str(val))
            if col_moneda and (idx + 1) == col_moneda:
                largo += 5
            anchos[idx] = max(anchos[idx], largo)


def _llenar_hoja_historial(ws, trabajador_id: int | None) -> tuple[str, list[int]]:
    """Llena la hoja de Excel con el historial de movimientos y acciones del sistema."""
    ws.title = "Bitácora de Auditoría"
    ws.freeze_panes = "A2"

    columnas = [
        "Fecha y Hora",
        "Acción",
        "Insumo",
        "No. Serie",
        "Cantidad",
        "Trabajador Origen",
        "Trabajador Destino",
        "Validó (Almacenista)",
        "Detalle",
        "Firma Digital",
    ]
    anchos = [len(c) for c in columnas]
    ws.append(_crear_fila_encabezado(ws, columnas))

    logs = (
        HistorialMovimientoLog.objects.select_related(
            "almacenista", "usuario_origen", "usuario_destino", "insumo", "item_unico"
        )
        .only(
            "fecha_hora",
            "tipo_accion",
            "cantidad",
            "detalle",
            "tokens_utilizados",
            "insumo__nombre",
            "item_unico__numero_serie",
            "usuario_origen__first_name",
            "usuario_origen__last_name",
            "usuario_origen__username",
            "usuario_destino__first_name",
            "usuario_destino__last_name",
            "usuario_destino__username",
            "almacenista__first_name",
            "almacenista__last_name",
            "almacenista__username",
        )
        .order_by("-fecha_hora")
    )

    if trabajador_id:
        logs = logs.filter(
            Q(usuario_origen_id=trabajador_id) | Q(usuario_destino_id=trabajador_id)
        )

    for log in logs.iterator(chunk_size=2000):
        origen = (
            (log.usuario_origen.get_full_name() or log.usuario_origen.username)
            if log.usuario_origen
            else "—"
        )
        destino = (
            (log.usuario_destino.get_full_name() or log.usuario_destino.username)
            if log.usuario_destino
            else "—"
        )
        fila = [
            timezone.localtime(log.fecha_hora).strftime("%Y-%m-%d %H:%M"),
            log.tipo_accion,
            log.insumo.nombre,
            log.item_unico.numero_serie if log.item_unico else "N/A",
            log.cantidad,
            origen,
            destino,
            log.almacenista.get_full_name() or log.almacenista.username,
            log.detalle,
            log.tokens_utilizados or "—",
        ]
        _registrar_ancho(anchos, fila)
        ws.append(fila)

    return f"Auditoria_Movimientos_{datetime.now():%Y%m%d}.xlsx", anchos


def _llenar_hoja_resguardos(ws, trabajador_id: int | None) -> tuple[str, list[int]]:
    """Llena la hoja de Excel con los resguardos activos de los trabajadores."""
    ws.title = "Resguardos Activos"
    ws.freeze_panes = "A2"

    columnas = [
        "No. Empleado",
        "Trabajador",
        "Insumo",
        "Categoría",
        "No. Serie",
        "Cantidad",
        "Valor Unitario (MXN)",
        "Fecha Entrega",
    ]
    anchos = [len(c) for c in columnas]
    ws.append(_crear_fila_encabezado(ws, columnas))

    qs = (
        ResguardoActual.objects.filter(activo=True)
        .select_related("trabajador", "insumo", "item_unico")
        .only(
            "cantidad",
            "fecha_entrega",
            "trabajador__numero_empleado",
            "trabajador__first_name",
            "trabajador__last_name",
            "trabajador__username",
            "insumo__nombre",
            "insumo__categoria",
            "insumo__precio_referencia",
            "item_unico__numero_serie",
            "item_unico__costo_compra",
        )
        .order_by("trabajador__first_name")
    )

    if trabajador_id:
        qs = qs.filter(trabajador_id=trabajador_id)

    for r in qs.iterator(chunk_size=2000):
        valor = float(
            r.item_unico.costo_compra
            if (r.item_unico and r.item_unico.costo_compra)
            else r.insumo.precio_referencia
        )
        celda_moneda = WriteOnlyCell(ws, value=valor)
        celda_moneda.number_format = FORMATO_MONEDA

        valores_crudos = [
            r.trabajador.numero_empleado or "S/N",
            r.trabajador.get_full_name() or r.trabajador.username,
            r.insumo.nombre,
            r.insumo.get_categoria_display(),
            r.item_unico.numero_serie if r.item_unico else "Consumible",
            r.cantidad,
            valor,
            timezone.localtime(r.fecha_entrega).strftime("%Y-%m-%d %H:%M"),
        ]
        _registrar_ancho(anchos, valores_crudos, col_moneda=7)

        fila = valores_crudos[:6] + [celda_moneda] + valores_crudos[7:]
        ws.append(fila)

    return f"Reporte_Resguardos_{datetime.now():%Y%m%d}.xlsx", anchos


def _llenar_hoja_inventario(ws) -> tuple[str, list[int]]:
    """Llena la hoja de Excel con el inventario global de insumos y herramientas."""
    ws.title = "Inventario Global"
    ws.freeze_panes = "A2"

    columnas = [
        "ID",
        "Insumo",
        "Categoría",
        "Control",
        "En Almacén",
        "Asignados",
        "Stock Mínimo",
        "Estado Abasto",
        "Precio Ref. (MXN)",
    ]
    anchos = [len(c) for c in columnas]
    ws.append(_crear_fila_encabezado(ws, columnas))

    subquery_asignados = (
        ResguardoActual.objects.filter(insumo=OuterRef("pk"), activo=True)
        .values("insumo")
        .annotate(total=Sum("cantidad"))
        .values("total")
    )

    insumos_qs = (
        Insumo.objects.filter(activo=True)
        .select_related("stock_consumible")
        .annotate(
            total_serie_almacen=Count(
                "items_unicos",
                filter=Q(items_unicos__estatus_ubicacion="EN_ALMACEN"),
            ),
            total_serie_asignados=Count(
                "items_unicos",
                filter=Q(items_unicos__estatus_ubicacion="ASIGNADO"),
            ),
            total_consumible_asignados=Coalesce(Subquery(subquery_asignados), 0),
        )
        .order_by("nombre")
    )

    for ins in insumos_qs.iterator(chunk_size=2000):
        if ins.tipo_control == Insumo.TipoControl.SERIE:
            en_almacen = ins.total_serie_almacen
            asignados = ins.total_serie_asignados
        else:
            stock = getattr(ins, "stock_consumible", None)
            en_almacen = stock.cantidad_disponible if stock else 0
            asignados = ins.total_consumible_asignados

        bajo_stock = en_almacen <= ins.stock_minimo
        alerta = "BAJO STOCK" if bajo_stock else "OK"
        precio = float(ins.precio_referencia)

        valores_crudos = [
            ins.id,
            ins.nombre,
            ins.get_categoria_display(),
            ins.get_tipo_control_display(),
            en_almacen,
            asignados,
            ins.stock_minimo,
            alerta,
            precio,
        ]
        _registrar_ancho(anchos, valores_crudos, col_moneda=9)

        fila = []
        for idx, val in enumerate(valores_crudos):
            cell = WriteOnlyCell(ws, value=val)
            if idx == 8:
                cell.number_format = FORMATO_MONEDA
            if bajo_stock:
                cell.fill = ALERTA_FILL
                if idx == 7:
                    cell.font = ALERTA_FONT
            fila.append(cell)

        ws.append(fila)

    return f"Inventario_Global_{datetime.now():%Y%m%d}.xlsx", anchos


@router.get("/reportes/excel", tags=["Oficina - Auditoría y Reportes"])
def exportar_reporte_excel(
    request, tipo: str = "inventario", trabajador_id: int | None = None
):
    """Genera y descarga un archivo Excel (.xlsx)."""
    solo_admin(request)
    wb = Workbook(write_only=True)
    ws = wb.create_sheet()

    if tipo == "historial":
        nombre_archivo, anchos = _llenar_hoja_historial(ws, trabajador_id)
    elif tipo == "resguardos":
        nombre_archivo, anchos = _llenar_hoja_resguardos(ws, trabajador_id)
    else:
        nombre_archivo, anchos = _llenar_hoja_inventario(ws)

    for idx, ancho in enumerate(anchos, start=1):
        ws.column_dimensions[get_column_letter(idx)].width = min(ancho + 5, 60)

    ws.auto_filter.ref = f"A1:{get_column_letter(len(anchos))}1"

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)

    response = HttpResponse(
        output.getvalue(),
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    response["Content-Disposition"] = f'attachment; filename="{nombre_archivo}"'
    return response
