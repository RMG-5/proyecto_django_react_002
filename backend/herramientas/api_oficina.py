import io
from datetime import datetime
from django.db import transaction
from django.db.models import Count, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.http import HttpResponse
from django.utils import timezone
from ninja import Router
from ninja.errors import HttpError
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

from .models import (
    Usuario,
    Insumo,
    Kit,
    DetalleKit,
    ItemUnico,
    StockConsumible,
    ResguardoActual,
    AdeudoTrabajador,
)
from .schemas import (
    InsumoIn,
    InsumoOut,
    KitIn,
    KitOut,
    ItemUnicoIn,
    ItemUnicoUpdateIn,
    ItemUnicoOut,
    EntradaConsumibleIn,
    AdeudoOut,
    SaldarAdeudoIn,
    ErrorOut,
)


router = Router(tags=["Panel Oficina (CRUD y Reportes)"])


def solo_admin(request):
    if request.auth.rol != Usuario.Rol.ADMIN and not request.auth.is_superuser:
        raise HttpError(403, "Acceso exclusivo para administradores de oficina.")


# ==============================================================================
# 1. CRUD DE CATÁLOGO DE INSUMOS
# ==============================================================================

@router.get("/insumos", response=list[InsumoOut])
def listar_insumos(request, solo_activos: bool = True, categoria: str = None):
    """Lista todos los insumos y herramientas, con opción de filtrar por activos y categoría."""
    qs = Insumo.objects.select_related("stock_consumible").prefetch_related("items_unicos").all()
    if solo_activos:
        qs = qs.filter(activo=True)
    if categoria:
        qs = qs.filter(categoria=categoria)
    return qs.order_by("nombre")


@router.post("/insumos", response={201: InsumoOut, 400: ErrorOut})
@transaction.atomic
def crear_insumo(request, payload: InsumoIn):
    """Crea un nuevo insumo o herramienta en el catálogo de oficina."""
    solo_admin(request)
    insumo = Insumo.objects.create(creado_por=request.auth, **payload.dict())
    # Si es consumible, inicializamos su registro de stock en 0 automáticamente
    if insumo.tipo_control == Insumo.TipoControl.CANTIDAD:
        StockConsumible.objects.create(creado_por=request.auth, insumo=insumo, cantidad_disponible=0)
    return 201, insumo


@router.put("/insumos/{insumo_id}", response=InsumoOut)
def actualizar_insumo(request, insumo_id: int, payload: InsumoIn):
    """Actualiza los datos de un insumo o herramienta en el catálogo de oficina."""
    solo_admin(request)
    insumo = get_object_or_404(Insumo, id=insumo_id)
    for attr, value in payload.dict().items():
        setattr(insumo, attr, value)
    insumo.modificado_por = request.auth
    insumo.save()
    return insumo


@router.delete("/insumos/{insumo_id}", response={204: None})
def desactivar_insumo(request, insumo_id: int):
    """Borrado lógico (soft-delete) para no romper el historial de movimientos."""
    solo_admin(request)
    insumo = get_object_or_404(Insumo, id=insumo_id)
    insumo.activo = False
    insumo.modificado_por = request.auth
    insumo.save()
    return 204, None


# ==============================================================================
# 2. CRUD DE KITS
# ==============================================================================

@router.get("/kits", response=list[KitOut])
def listar_kits(request):
    """Lista todos los kits activos, con sus insumos y cantidades correspondientes."""
    return Kit.objects.filter(activo=True).prefetch_related("items__insumo").order_by("nombre")


@router.post("/kits", response={201: KitOut})
@transaction.atomic
def crear_kit(request, payload: KitIn):
    """Crea un nuevo kit predefinido en el catálogo de oficina."""
    solo_admin(request)
    kit = Kit.objects.create(
        creado_por=request.auth,
        nombre=payload.nombre,
        descripcion=payload.descripcion,
        activo=payload.activo,
    )
    for item in payload.items:
        DetalleKit.objects.create(kit=kit, insumo_id=item.insumo_id, cantidad=item.cantidad)
    return 201, kit


@router.put("/kits/{kit_id}", response=KitOut)
@transaction.atomic
def actualizar_kit(request, kit_id: int, payload: KitIn):
    """Actualiza los datos de un kit y reemplaza su detalle de insumos."""
    solo_admin(request)
    kit = get_object_or_404(Kit, id=kit_id)
    kit.nombre = payload.nombre
    kit.descripcion = payload.descripcion
    kit.activo = payload.activo
    kit.modificado_por = request.auth
    kit.save()

    # Reemplazamos el detalle del kit con la nueva lista
    kit.items.all().delete()
    for item in payload.items:
        DetalleKit.objects.create(kit=kit, insumo_id=item.insumo_id, cantidad=item.cantidad)
    return kit


# ==============================================================================
# 3. ALTA DE INVENTARIO (ÍTEMS CON SERIE Y ENTRADA DE CONSUMIBLES)
# ==============================================================================

@router.get("/items-unicos", response=list[ItemUnicoOut])
def listar_items_unicos(request, insumo_id: int = None, estatus: str = None):
    """Lista todos los items únicos, con opción de filtrar por insumo y estatus."""
    qs = ItemUnico.objects.select_related("insumo").all()
    if insumo_id:
        qs = qs.filter(insumo_id=insumo_id)
    if estatus:
        qs = qs.filter(estatus_ubicacion=estatus)
    return qs.order_by("-fecha_creacion")


@router.post("/items-unicos", response={201: ItemUnicoOut, 400: ErrorOut})
def registrar_item_unico(request, payload: ItemUnicoIn):
    """Registra un nuevo item único (herramienta o insumo con número de serie)."""
    solo_admin(request)
    insumo = get_object_or_404(Insumo, id=payload.insumo_id)
    if insumo.tipo_control != Insumo.TipoControl.SERIE:
        return 400, {"detail": "Este insumo se controla por cantidad, no por número de serie."}
    if ItemUnico.objects.filter(numero_serie=payload.numero_serie).exists():
        return 400, {"detail": f"El número de serie '{payload.numero_serie}' ya existe en el sistema."}

    item = ItemUnico.objects.create(creado_por=request.auth, **payload.dict())
    return 201, item


@router.patch("/items-unicos/{item_id}", response=ItemUnicoOut)
def actualizar_item_unico(request, item_id: int, payload: ItemUnicoUpdateIn):
    """Permite enviar a reparación, dar de baja o actualizar estado físico."""
    solo_admin(request)
    item = get_object_or_404(ItemUnico, id=item_id)
    for attr, value in payload.dict(exclude_unset=True).items():
        setattr(item, attr, value)
    item.modificado_por = request.auth
    item.save()
    return item


@router.post("/consumibles/entrada", response={200: InsumoOut, 400: ErrorOut})
@transaction.atomic
def registrar_entrada_consumible(request, payload: EntradaConsumibleIn):
    """Suma stock al almacén cuando llega una compra de consumibles (guantes, tapones, etc.)."""
    solo_admin(request)
    insumo = get_object_or_404(Insumo, id=payload.insumo_id)
    if insumo.tipo_control != Insumo.TipoControl.CANTIDAD:
        return 400, {"detail": "Este insumo requiere registro individual por número de serie."}

    stock, _ = StockConsumible.objects.select_for_update().get_or_create(insumo=insumo)
    stock.cantidad_disponible += payload.cantidad_sumar
    if payload.fecha_ultima_compra:
        stock.fecha_ultima_compra = payload.fecha_ultima_compra
    if payload.precio_ultima_compra is not None:
        stock.precio_ultima_compra = payload.precio_ultima_compra
    stock.modificado_por = request.auth
    stock.save()
    return 200, insumo


# ==============================================================================
# 4. GESTIÓN DE ADEUDOS (SALDAR DEUDAS EN OFICINA)
# ==============================================================================

@router.get("/adeudos", response=list[AdeudoOut])
def listar_todos_adeudos(request, solo_pendientes: bool = True):
    """Lista todos los adeudos de trabajadores, con opción de filtrar solo los pendientes."""
    solo_admin(request)
    qs = AdeudoTrabajador.objects.select_related("trabajador", "insumo", "item_unico").all()
    if solo_pendientes:
        qs = qs.filter(estatus_pago=AdeudoTrabajador.EstatusPago.PENDIENTE)
    return qs.order_by("-fecha_incidente")


@router.post("/adeudos/{adeudo_id}/saldar", response=AdeudoOut)
def saldar_adeudo(request, adeudo_id: int, payload: SaldarAdeudoIn):
    """Marca un adeudo como pagado y quita automáticamente la alerta roja al trabajador."""
    solo_admin(request)
    adeudo = get_object_or_404(AdeudoTrabajador, id=adeudo_id)
    adeudo.estatus_pago = AdeudoTrabajador.EstatusPago.PAGADO
    adeudo.fecha_pago = timezone.now()
    adeudo.observaciones = f"{adeudo.observaciones} | Saldado: {payload.observaciones}".strip(" |")
    adeudo.modificado_por = request.auth
    adeudo.save()
    return adeudo


# ==============================================================================
# 5. REPORTES EXPORTABLES A EXCEL (.XLSX)
# ==============================================================================

@router.get("/reportes/excel")
def exportar_reporte_excel(request, tipo: str = "inventario", trabajador_id: int = None):
    """
    Genera y descarga un archivo Excel (.xlsx).
    Parámetros:
    - tipo='inventario' -> Estado general del almacén (seriadas + consumibles)
    - tipo='resguardos' -> Qué tiene cada trabajador (opcional: filtrar por trabajador_id)
    """
    solo_admin(request)
    wb = Workbook()
    ws = wb.active

    # Estilos reutilizables
    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="1F4E78", end_color="1F4E78", fill_type="solid")
    alerta_fill = PatternFill(start_color="FFC7CE", end_color="FFC7CE", fill_type="solid")
    alerta_font = Font(bold=True, color="9C0006")
    formato_moneda = '"$"#,##0.00'

    if tipo == "resguardos":
        ws.title = "Resguardos Activos"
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
        ws.append(columnas)

        qs = ResguardoActual.objects.filter(activo=True).select_related(
            "trabajador", "insumo", "item_unico"
        )
        if trabajador_id:
            qs = qs.filter(trabajador_id=trabajador_id)

        for r in qs.order_by("trabajador__first_name"):
            valor = (
                r.item_unico.costo_compra
                if (r.item_unico and r.item_unico.costo_compra)
                else r.insumo.precio_referencia
            )
            ws.append([
                r.trabajador.numero_empleado or "S/N",
                r.trabajador.get_full_name() or r.trabajador.username,
                r.insumo.nombre,
                r.insumo.get_categoria_display(),
                r.item_unico.numero_serie if r.item_unico else "Consumible",
                r.cantidad,
                float(valor),
                r.fecha_entrega.strftime("%Y-%m-%d %H:%M"),
            ])

        col_moneda = 7  # Columna G: "Valor Unitario (MXN)"
        nombre_archivo = f"Reporte_Resguardos_{datetime.now():%Y%m%d}.xlsx"

    else:
        ws.title = "Inventario Global"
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
        ws.append(columnas)

        # Subconsulta aislada para evitar duplicados al sumar consumibles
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

        for ins in insumos_qs:
            if ins.tipo_control == Insumo.TipoControl.SERIE:
                en_almacen = ins.total_serie_almacen
                asignados = ins.total_serie_asignados
            else:
                stock = getattr(ins, "stock_consumible", None)
                en_almacen = stock.cantidad_disponible if stock else 0
                asignados = ins.total_consumible_asignados

            alerta = "BAJO STOCK" if en_almacen <= ins.stock_minimo else "OK"
            ws.append([
                ins.id,
                ins.nombre,
                ins.get_categoria_display(),
                ins.get_tipo_control_display(),
                en_almacen,
                asignados,
                ins.stock_minimo,
                alerta,
                float(ins.precio_referencia),
            ])

            # Resaltar fila completa en rojo suave si tiene "BAJO STOCK"
            if alerta == "BAJO STOCK":
                for cell in ws[ws.max_row]:
                    cell.fill = alerta_fill
                    if cell.column == 8:  # Columna H: "Estado Abasto" en rojo oscuro y negritas
                        cell.font = alerta_font

        col_moneda = 9  # Columna I: "Precio Ref. (MXN)"
        nombre_archivo = f"Inventario_Global_{datetime.now():%Y%m%d}.xlsx"

    # 1. Estilizar encabezados
    ws.row_dimensions[1].height = 24
    for cell in ws[1]:
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")

    # 2. Inmovilizar fila de encabezados y activar filtros automáticos
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions

    # 3. Aplicar formato de moneda a las filas de datos (desde fila 2 en adelante)
    for row in ws.iter_rows(min_row=2, min_col=col_moneda, max_col=col_moneda):
        for cell in row:
            cell.number_format = formato_moneda

    # 4. Autoajustar ancho de columnas (considerando espacio extra para la flecha del filtro)
    for col in ws.columns:
        max_length = 0
        col_letter = get_column_letter(col[0].column)
        for cell in col:
            if cell.value is not None:
                largo = len(str(cell.value))
                if cell.column == col_moneda and cell.row > 1:
                    largo += 5
                if largo > max_length:
                    max_length = largo
        ws.column_dimensions[col_letter].width = max_length + 5

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)

    response = HttpResponse(
        output.getvalue(),
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    response["Content-Disposition"] = f'attachment; filename="{nombre_archivo}"'
    return response
