import secrets
from datetime import timedelta

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone

from .models import (
    AdeudoTrabajador,
    DetalleKit,
    DetalleOrdenMovimiento,
    HistorialMovimientoLog,
    Insumo,
    ItemUnico,
    OrdenMovimiento,
    ResguardoActual,
    StockConsumible,
    Usuario,
)


# Genera un código aleatorio de 6 dígitos como string, rellenando con ceros a la izquierda si es necesario.
def _generar_codigo_6_digitos() -> str:
    return f"{secrets.randbelow(1000000):06d}"


# ==============================================================================
# 1. CREACIÓN Y CANCELACIÓN DE ÓRDENES
# ==============================================================================


def _validar_disponibilidad_previa_orden(
    *,
    creado_por: Usuario,
    tipo_movimiento: str,
    trabajador_origen: Usuario | None,
    detalles_a_crear: list[DetalleOrdenMovimiento],
):
    """
    Valida disponibilidad antes de crear la orden:
    - Trabajadores en campo: pueden solicitar entregas sin importar el stock actual.
    - Oficina / Almacén: no pueden generar entregas/reemplazos si no hay stock suficiente.
    - Devoluciones / Traspasos: siempre se valida que el trabajador origen tenga el equipo en resguardo.
    """
    demanda_por_insumo: dict[int, int] = {}
    for det in detalles_a_crear:
        ins_id = det.insumo_id or det.insumo.id
        demanda_por_insumo[ins_id] = demanda_por_insumo.get(ins_id, 0) + det.cantidad

    insumos_map = Insumo.objects.select_related("stock_consumible").in_bulk(
        demanda_por_insumo.keys()
    )

    es_trabajador_campo = creado_por.rol == Usuario.Rol.TRABAJADOR

    # CASO 1: Salida de almacén (ENTREGA o REEMPLAZO_ROTURA)
    # Solo bloqueamos por stock si la orden la genera Oficina o Almacén
    if not es_trabajador_campo and tipo_movimiento in [
        OrdenMovimiento.TipoMovimiento.ENTREGA,
        OrdenMovimiento.TipoMovimiento.REEMPLAZO_ROTURA,
    ]:
        for ins_id, cant_requerida in demanda_por_insumo.items():
            insumo = insumos_map[ins_id]
            if insumo.tipo_control == Insumo.TipoControl.SERIE:
                disponibles = ItemUnico.objects.filter(
                    insumo=insumo,
                    estatus_ubicacion=ItemUnico.EstatusUbicacion.EN_ALMACEN,
                ).count()
            else:
                stock = getattr(insumo, "stock_consumible", None)
                disponibles = stock.cantidad_disponible if stock else 0

            if cant_requerida > disponibles:
                raise ValidationError(
                    f"Stock insuficiente para '{insumo.nombre}': se solicitan {cant_requerida} y solo hay {disponibles} en almacén."
                )

    # CASO 2: Salida de trabajador (DEVOLUCION o TRASPASO)
    # Aplica para todos: nadie puede devolver o traspasar herramientas que no tiene asignadas
    elif (
        tipo_movimiento
        in [
            OrdenMovimiento.TipoMovimiento.DEVOLUCION,
            OrdenMovimiento.TipoMovimiento.TRASPASO,
        ]
        and trabajador_origen
    ):
        for ins_id, cant_requerida in demanda_por_insumo.items():
            insumo = insumos_map[ins_id]
            en_resguardo = (
                ResguardoActual.objects.filter(
                    trabajador=trabajador_origen,
                    insumo=insumo,
                    activo=True,
                ).aggregate(total=Sum("cantidad"))["total"]
                or 0
            )
            if cant_requerida > en_resguardo:
                raise ValidationError(
                    f"El trabajador {trabajador_origen.username} solo tiene {en_resguardo} unidad(es) de '{insumo.nombre}' en resguardo (intentas mover {cant_requerida})."
                )


@transaction.atomic
def crear_orden_movimiento(
    *,
    creado_por: Usuario,
    tipo_movimiento: str,
    trabajador_origen: Usuario | None = None,
    trabajador_destino: Usuario | None = None,
    items_solicitados: list[dict] | None = None,
    kits_ids: list[int] | None = None,
    motivo: str = "",
    auto_aprobar: bool = False,
) -> OrdenMovimiento:
    """Crea una nueva orden de movimiento de insumos, validando actores y estatus."""
    items_solicitados = items_solicitados or []
    kits_ids = kits_ids or []

    # Validaciones de actores y estatus activo
    if tipo_movimiento in [
        OrdenMovimiento.TipoMovimiento.ENTREGA,
        OrdenMovimiento.TipoMovimiento.REEMPLAZO_ROTURA,
    ]:
        if not trabajador_destino or not trabajador_destino.is_active:
            raise ValidationError(
                "Se requiere un trabajador destino activo para una entrega o reemplazo."
            )

    elif tipo_movimiento == OrdenMovimiento.TipoMovimiento.DEVOLUCION:
        if not trabajador_origen:
            raise ValidationError(
                "Una orden de devolución requiere un trabajador origen."
            )

    elif tipo_movimiento == OrdenMovimiento.TipoMovimiento.TRASPASO:
        if (
            not trabajador_origen
            or not trabajador_destino
            or not trabajador_destino.is_active
        ):
            raise ValidationError(
                "Un traspaso requiere trabajador origen y trabajador destino activo."
            )
        if trabajador_origen.id == trabajador_destino.id:
            raise ValidationError(
                "El trabajador origen y destino no pueden ser la misma persona."
            )

    estatus_inicial = (
        OrdenMovimiento.EstatusOrden.APROBADA
        if auto_aprobar
        else OrdenMovimiento.EstatusOrden.PENDIENTE
    )

    orden = OrdenMovimiento.objects.create(
        creado_por=creado_por,
        modificado_por=creado_por,
        tipo_movimiento=tipo_movimiento,
        estatus=estatus_inicial,
        trabajador_origen=trabajador_origen,
        trabajador_destino=trabajador_destino,
        motivo=motivo,
    )

    detalles_a_crear = []
    renglones_consumibles = {}

    # 1. Procesar Kits seleccionados y desglosarlos
    if kits_ids:
        if tipo_movimiento == OrdenMovimiento.TipoMovimiento.REEMPLAZO_ROTURA:
            raise ValidationError(
                "No se pueden usar kits completos en una orden de reemplazo por rotura."
            )
        detalles_kit = DetalleKit.objects.filter(kit_id__in=kits_ids).select_related(
            "insumo"
        )
        for dk in detalles_kit:
            if dk.insumo.tipo_control == Insumo.TipoControl.SERIE:
                for _ in range(dk.cantidad):
                    detalles_a_crear.append(
                        DetalleOrdenMovimiento(
                            orden=orden,
                            insumo=dk.insumo,
                            item_unico=None,
                            cantidad=1,
                        )
                    )
            else:
                renglones_consumibles[dk.insumo.id] = (
                    renglones_consumibles.get(dk.insumo.id, 0) + dk.cantidad
                )

    # 2. Procesar insumos individuales (una sola consulta con in_bulk)
    insumos_ids = [item["insumo_id"] for item in items_solicitados]
    insumos_map = Insumo.objects.in_bulk(insumos_ids)

    for item in items_solicitados:
        insumo = insumos_map.get(item["insumo_id"])
        if not insumo:
            raise ValidationError(f"El insumo ID {item['insumo_id']} no existe.")

        item_unico_id = item.get("item_unico_id")
        item_reemplazado_id = item.get("item_unico_reemplazado_id")
        cantidad = item.get("cantidad", 1)

        if cantidad <= 0:
            raise ValidationError(
                f"La cantidad para '{insumo.nombre}' debe ser mayor a cero."
            )

        if insumo.tipo_control == Insumo.TipoControl.SERIE:
            if tipo_movimiento == OrdenMovimiento.TipoMovimiento.REEMPLAZO_ROTURA:
                if not item_reemplazado_id:
                    raise ValidationError(
                        f"Debes seleccionar el número de serie dañado de '{insumo.nombre}' a reemplazar."
                    )
                detalles_a_crear.append(
                    DetalleOrdenMovimiento(
                        orden=orden,
                        insumo=insumo,
                        item_unico_id=item_unico_id,  # Puede ser None y escanearse en almacén
                        item_unico_reemplazado_id=item_reemplazado_id,
                        cantidad=1,
                    )
                )
            elif item_unico_id:
                detalles_a_crear.append(
                    DetalleOrdenMovimiento(
                        orden=orden,
                        insumo=insumo,
                        item_unico_id=item_unico_id,
                        cantidad=1,
                    )
                )
            else:
                for _ in range(cantidad):
                    detalles_a_crear.append(
                        DetalleOrdenMovimiento(
                            orden=orden,
                            insumo=insumo,
                            item_unico=None,
                            cantidad=1,
                        )
                    )
        else:
            renglones_consumibles[insumo.id] = (
                renglones_consumibles.get(insumo.id, 0) + cantidad
            )

    # 3. Agregar consumibles agrupados a la lista
    for insumo_id, total_cantidad in renglones_consumibles.items():
        detalles_a_crear.append(
            DetalleOrdenMovimiento(
                orden=orden,
                insumo_id=insumo_id,
                item_unico=None,
                cantidad=total_cantidad,
            )
        )

    if not detalles_a_crear:
        raise ValidationError(
            "La orden no puede crearse vacía; agrega al menos un insumo o kit."
        )

    _validar_disponibilidad_previa_orden(
        creado_por=creado_por,
        tipo_movimiento=tipo_movimiento,
        trabajador_origen=trabajador_origen,
        detalles_a_crear=detalles_a_crear,
    )

    DetalleOrdenMovimiento.objects.bulk_create(detalles_a_crear)
    return orden


@transaction.atomic
def cancelar_orden_movimiento(
    *,
    orden_id: int,
    usuario: Usuario,
    motivo_cancelacion: str = "",
) -> OrdenMovimiento:
    """Cancela una orden de movimiento, validando permisos y estatus."""
    orden = OrdenMovimiento.objects.select_for_update().get(id=orden_id)

    if orden.estatus in [
        OrdenMovimiento.EstatusOrden.COMPLETADA,
        OrdenMovimiento.EstatusOrden.RECHAZADA,
        OrdenMovimiento.EstatusOrden.CANCELADA,
    ]:
        raise ValidationError(
            f"No se puede cancelar una orden que ya está {orden.get_estatus_display().lower()}."
        )

    es_creador = orden.creado_por_id == usuario.id
    es_admin = usuario.rol == Usuario.Rol.ADMINISTRADOR or usuario.is_superuser
    es_almacenista = usuario.rol == Usuario.Rol.ALMACENISTA

    # Reglas de quién puede cancelar:
    # 1. El trabajador puede cancelar su propia solicitud solo si sigue PENDIENTE.
    # 2. Almacenista puede cancelar órdenes que él creó si no se han completado.
    # 3. Administrador puede cancelar cualquier orden PENDIENTE o APROBADA.
    if usuario.rol == Usuario.Rol.TRABAJADOR:
        if not es_creador or orden.estatus != OrdenMovimiento.EstatusOrden.PENDIENTE:
            raise ValidationError(
                "Solo puedes cancelar tus propias solicitudes mientras estén pendientes."
            )
    elif es_almacenista:
        if not es_creador:
            raise ValidationError("Solo puedes cancelar movimientos iniciados por ti.")
    elif not es_admin:
        raise ValidationError("No tienes permisos para cancelar esta orden.")

    orden.estatus = OrdenMovimiento.EstatusOrden.CANCELADA
    texto_motivo = motivo_cancelacion.strip() or f"Cancelada por {usuario.username}"
    orden.motivo = f"{orden.motivo} | {texto_motivo}".strip(" |")
    orden.modificado_por = usuario
    orden.save()
    return orden


# ==============================================================================
# 2. GENERACIÓN Y VALIDACIÓN DE TOKENS TEMPORALES
# ==============================================================================


@transaction.atomic
def generar_tokens_orden(orden_id: int, minutos_validez: int = 10) -> OrdenMovimiento:
    """Genera códigos de confirmación temporales para una orden aprobada."""
    orden = OrdenMovimiento.objects.select_for_update().get(id=orden_id)

    if orden.estatus != OrdenMovimiento.EstatusOrden.APROBADA:
        raise ValidationError("Solo se pueden generar códigos para órdenes aprobadas.")

    expiracion = timezone.now() + timedelta(minutes=minutos_validez)

    if (
        orden.tipo_movimiento
        in [
            OrdenMovimiento.TipoMovimiento.DEVOLUCION,
            OrdenMovimiento.TipoMovimiento.TRASPASO,
        ]
        and not orden.token_origen_validado
    ):
        orden.token_origen = _generar_codigo_6_digitos()
        orden.token_origen_expira = expiracion

    if (
        orden.tipo_movimiento
        in [
            OrdenMovimiento.TipoMovimiento.ENTREGA,
            OrdenMovimiento.TipoMovimiento.REEMPLAZO_ROTURA,
            OrdenMovimiento.TipoMovimiento.TRASPASO,
        ]
        and not orden.token_destino_validado
    ):
        orden.token_destino = _generar_codigo_6_digitos()
        orden.token_destino_expira = expiracion

    orden.save()
    return orden


@transaction.atomic
def validar_token_y_procesar_orden(
    *,
    orden_id: int,
    almacenista: Usuario,
    rol_firmante: str,
    codigo_ingresado: str,
    series_asignadas: dict[int, int] | None = None,
) -> OrdenMovimiento:
    """Valida el token ingresado por el almacenista y procesa la orden si corresponde."""
    series_asignadas = series_asignadas or {}
    orden = OrdenMovimiento.objects.select_for_update().get(id=orden_id)
    ahora = timezone.now()

    if orden.estatus != OrdenMovimiento.EstatusOrden.APROBADA:
        raise ValidationError(
            f"La orden no está lista para procesarse (Estatus: {orden.estatus})."
        )

    # Validar que no vengan series duplicadas en la misma asignación
    ids_series = list(series_asignadas.values())
    if len(ids_series) != len(set(ids_series)):
        raise ValidationError(
            "No puedes asignar el mismo número de serie a dos insumos distintos."
        )

    # Vincular y validar pertenencia de cada serie escaneada
    if series_asignadas:
        detalles_ids = [int(k) for k in series_asignadas]
        detalles_map = DetalleOrdenMovimiento.objects.select_related("insumo").in_bulk(
            detalles_ids
        )
        items_map = ItemUnico.objects.select_related("insumo").in_bulk(ids_series)
        detalles_a_actualizar = []

        for detalle_id_raw, item_unico_id_raw in series_asignadas.items():
            detalle = detalles_map.get(int(detalle_id_raw))
            if not detalle or detalle.orden_id != orden.id:
                raise ValidationError(
                    f"El detalle ID {detalle_id_raw} no pertenece a esta orden."
                )

            item_unico = items_map.get(int(item_unico_id_raw))
            if not item_unico:
                raise ValidationError(
                    f"El ítem seriado ID {item_unico_id_raw} no existe."
                )

            if item_unico.insumo_id != detalle.insumo_id:
                raise ValidationError(
                    f"La serie '{item_unico.numero_serie}' pertenece a '{item_unico.insumo.nombre}', "
                    f"pero el renglón requiere '{detalle.insumo.nombre}'."
                )

            if (
                detalle.item_unico_reemplazado_id
                and item_unico.id == detalle.item_unico_reemplazado_id
            ):
                raise ValidationError(
                    f"No puedes entregar la misma serie '{item_unico.numero_serie}' que se está dando de baja por rotura."
                )

            detalle.item_unico = item_unico
            detalles_a_actualizar.append(detalle)

        DetalleOrdenMovimiento.objects.bulk_update(
            detalles_a_actualizar, ["item_unico"]
        )

    codigo_limpio = codigo_ingresado.strip()

    # Validar el token correspondiente
    if rol_firmante == "ORIGEN":
        if not orden.token_origen or orden.token_origen != codigo_limpio:
            raise ValidationError(
                "El código de confirmación del trabajador que entrega es incorrecto."
            )
        if orden.token_origen_expira and ahora > orden.token_origen_expira:
            raise ValidationError("El código ha expirado. Genera uno nuevo.")
        orden.token_origen_validado = True

    elif rol_firmante == "DESTINO":
        if not orden.token_destino or orden.token_destino != codigo_limpio:
            raise ValidationError(
                "El código de confirmación del trabajador que recibe es incorrecto."
            )
        if orden.token_destino_expira and ahora > orden.token_destino_expira:
            raise ValidationError("El código ha expirado. Genera uno nuevo.")
        orden.token_destino_validado = True
    else:
        raise ValidationError("Rol firmante inválido. Debe ser 'ORIGEN' o 'DESTINO'.")

    orden.almacenista = almacenista
    orden.modificado_por = almacenista
    orden.save()

    # Verificar si ya se cumplieron todas las firmas requeridas
    lista_para_cerrar = False
    if orden.tipo_movimiento in [
        OrdenMovimiento.TipoMovimiento.ENTREGA,
        OrdenMovimiento.TipoMovimiento.REEMPLAZO_ROTURA,
    ]:
        lista_para_cerrar = orden.token_destino_validado
    elif orden.tipo_movimiento == OrdenMovimiento.TipoMovimiento.DEVOLUCION:
        lista_para_cerrar = orden.token_origen_validado
    elif orden.tipo_movimiento == OrdenMovimiento.TipoMovimiento.TRASPASO:
        lista_para_cerrar = orden.token_origen_validado and orden.token_destino_validado

    if lista_para_cerrar:
        _ejecutar_movimiento_inventario(orden, almacenista)

    return orden


# ==============================================================================
# 3. EJECUCIÓN FÍSICA DE INVENTARIO Y BITÁCORA INMUTABLE
# ==============================================================================


# Helper interno para evitar repetir lógica de suma de consumibles con bloqueo
def _sumar_resguardo_consumible(
    trabajador: Usuario, insumo: Insumo, cantidad: int, almacenista: Usuario
):
    """Suma cantidad a un resguardo de consumible existente o crea uno nuevo si no existe."""
    resguardo = (
        ResguardoActual.objects.select_for_update()
        .filter(trabajador=trabajador, insumo=insumo, item_unico=None, activo=True)
        .first()
    )
    if resguardo:
        resguardo.cantidad += cantidad
        resguardo.modificado_por = almacenista
        resguardo.save()
    else:
        ResguardoActual.objects.create(
            creado_por=almacenista,
            modificado_por=almacenista,
            trabajador=trabajador,
            insumo=insumo,
            item_unico=None,
            cantidad=cantidad,
            almacenista_entrega=almacenista,
        )


def _entregar_desde_almacen(
    *,
    trabajador: Usuario,
    insumo: Insumo,
    item_unico: ItemUnico | None,
    cantidad: int,
    almacenista: Usuario,
):
    """Helper interno para descontar de almacén y sumar al resguardo del trabajador."""
    if insumo.tipo_control == Insumo.TipoControl.SERIE:
        item = ItemUnico.objects.select_for_update().get(id=item_unico.id)
        if item.estatus_ubicacion != ItemUnico.EstatusUbicacion.EN_ALMACEN:
            raise ValidationError(
                f"El ítem {item.numero_serie} ya no está disponible en almacén."
            )
        item.estatus_ubicacion = ItemUnico.EstatusUbicacion.ASIGNADO
        item.modificado_por = almacenista
        item.save()

        ResguardoActual.objects.create(
            creado_por=almacenista,
            modificado_por=almacenista,
            trabajador=trabajador,
            insumo=insumo,
            item_unico=item,
            cantidad=1,
            almacenista_entrega=almacenista,
        )
    else:
        try:
            stock = StockConsumible.objects.select_for_update().get(insumo=insumo)
        except StockConsumible.DoesNotExist:
            raise ValidationError(
                f"No hay registro de inventario configurado para '{insumo.nombre}'."
            )

        if stock.cantidad_disponible < cantidad:
            raise ValidationError(
                f"Stock insuficiente de '{insumo.nombre}' (Disponible: {stock.cantidad_disponible})."
            )
        stock.cantidad_disponible -= cantidad
        stock.modificado_por = almacenista
        stock.save()

        _sumar_resguardo_consumible(
            trabajador=trabajador,
            insumo=insumo,
            cantidad=cantidad,
            almacenista=almacenista,
        )


def _ejecutar_movimiento_inventario(orden: OrdenMovimiento, almacenista: Usuario):
    """Ejecuta los cambios físicos en inventario y resguardos según el tipo de movimiento."""
    detalles = orden.detalles.select_related(
        "insumo", "item_unico", "item_unico_reemplazado"
    ).all()
    tokens_usados = (
        f"Origen:{orden.token_origen or 'N/A'} | Destino:{orden.token_destino or 'N/A'}"
    )

    for det in detalles:
        insumo = det.insumo
        es_seriado = insumo.tipo_control == Insumo.TipoControl.SERIE

        if es_seriado and not det.item_unico:
            raise ValidationError(
                f"Falta asignar el número de serie físico para '{insumo.nombre}' antes de cerrar la orden."
            )

        # ----------------------------------------------------------------------
        # CASO A1: ENTREGA NORMAL (Almacén -> Trabajador Destino)
        # ----------------------------------------------------------------------
        if orden.tipo_movimiento == OrdenMovimiento.TipoMovimiento.ENTREGA:
            _entregar_desde_almacen(
                trabajador=orden.trabajador_destino,
                insumo=insumo,
                item_unico=det.item_unico,
                cantidad=det.cantidad,
                almacenista=almacenista,
            )

        # ----------------------------------------------------------------------
        # CASO A2: REEMPLAZO POR ROTURA (Baja ítem dañado + Entrega ítem nuevo)
        # ----------------------------------------------------------------------
        elif orden.tipo_movimiento == OrdenMovimiento.TipoMovimiento.REEMPLAZO_ROTURA:
            if es_seriado and not det.item_unico_reemplazado:
                raise ValidationError(
                    f"Falta indicar qué número de serie dañado de '{insumo.nombre}' se está reemplazando."
                )

            registrar_baja_por_rotura(
                trabajador=orden.trabajador_destino,
                insumo=insumo,
                almacenista=almacenista,
                item_unico_roto=det.item_unico_reemplazado,
                cantidad=det.cantidad,
                motivo=f"Reemplazo por rotura en Orden #{orden.id}. {orden.motivo}".strip(),
            )

            _entregar_desde_almacen(
                trabajador=orden.trabajador_destino,
                insumo=insumo,
                item_unico=det.item_unico,
                cantidad=det.cantidad,
                almacenista=almacenista,
            )

        # ----------------------------------------------------------------------
        # CASO B: DEVOLUCIÓN (Trabajador Origen -> Almacén)
        # ----------------------------------------------------------------------
        elif orden.tipo_movimiento == OrdenMovimiento.TipoMovimiento.DEVOLUCION:
            _cerrar_o_restar_resguardo(
                trabajador=orden.trabajador_origen,
                insumo=insumo,
                item_unico=det.item_unico,
                cantidad=det.cantidad,
                motivo="Devolución a almacén",
                modificado_por=almacenista,
            )
            if es_seriado:
                item = ItemUnico.objects.select_for_update().get(id=det.item_unico.id)
                item.estatus_ubicacion = ItemUnico.EstatusUbicacion.EN_ALMACEN
                item.modificado_por = almacenista
                item.save()
            else:
                stock, _ = StockConsumible.objects.select_for_update().get_or_create(
                    insumo=insumo
                )
                stock.cantidad_disponible += det.cantidad
                stock.modificado_por = almacenista
                stock.save()

        # ----------------------------------------------------------------------
        # CASO C: TRASPASO DIRECTO (Trabajador Origen -> Trabajador Destino)
        # ----------------------------------------------------------------------
        elif orden.tipo_movimiento == OrdenMovimiento.TipoMovimiento.TRASPASO:
            _cerrar_o_restar_resguardo(
                trabajador=orden.trabajador_origen,
                insumo=insumo,
                item_unico=det.item_unico,
                cantidad=det.cantidad,
                motivo=f"Traspasado a {orden.trabajador_destino.username}",
                modificado_por=almacenista,
            )
            if es_seriado:
                item = ItemUnico.objects.select_for_update().get(id=det.item_unico.id)
                item.estatus_ubicacion = ItemUnico.EstatusUbicacion.ASIGNADO
                item.modificado_por = almacenista
                item.save()

                ResguardoActual.objects.create(
                    creado_por=almacenista,
                    modificado_por=almacenista,
                    trabajador=orden.trabajador_destino,
                    insumo=insumo,
                    item_unico=item,
                    cantidad=1,
                    almacenista_entrega=almacenista,
                )
            else:
                resguardo_dest, creado = ResguardoActual.objects.get_or_create(
                    trabajador=orden.trabajador_destino,
                    insumo=insumo,
                    item_unico=None,
                    activo=True,
                    defaults={
                        "creado_por": almacenista,
                        "modificado_por": almacenista,
                        "cantidad": det.cantidad,
                        "almacenista_entrega": almacenista,
                    },
                )
                if not creado:
                    resguardo_dest.cantidad += det.cantidad
                    resguardo_dest.modificado_por = almacenista
                    resguardo_dest.save()

        # ----------------------------------------------------------------------
        # REGISTRO INMUTABLE EN LA BITÁCORA
        # ----------------------------------------------------------------------
        folio_texto = getattr(orden, "folio", f"#{orden.id}")
        HistorialMovimientoLog.objects.create(
            orden=orden,
            almacenista=almacenista,
            usuario_origen=orden.trabajador_origen,
            usuario_destino=orden.trabajador_destino,
            insumo=insumo,
            item_unico=det.item_unico,
            cantidad=det.cantidad,
            tipo_accion=orden.tipo_movimiento,
            detalle=f"Orden {folio_texto} completada. Motivo: {orden.motivo or 'Operación estándar'}",
            tokens_utilizados=tokens_usados,
        )

    orden.estatus = OrdenMovimiento.EstatusOrden.COMPLETADA
    orden.modificado_por = almacenista
    orden.save()


# Helper interno para descontar o cerrar el resguardo de un trabajador.
# Soporta descuento FIFO si existen múltiples registros de consumibles
def _cerrar_o_restar_resguardo(
    trabajador: Usuario,
    insumo: Insumo,
    item_unico: ItemUnico,
    cantidad: int,
    motivo: str,
    modificado_por: Usuario,
):
    """Cierra o descuenta resguardos de un trabajador según el insumo y cantidad especificada."""
    if item_unico:
        resguardo = (
            ResguardoActual.objects.select_for_update()
            .filter(
                trabajador=trabajador,
                item_unico=item_unico,
                activo=True,
            )
            .first()
        )

        if not resguardo:
            raise ValidationError(
                f"El trabajador {trabajador.username} no tiene asignado el número de serie {item_unico.numero_serie}."
            )

        resguardo.activo = False
        resguardo.motivo_cierre = motivo
        resguardo.modificado_por = modificado_por
        resguardo.save()
    else:
        resguardos = (
            ResguardoActual.objects.select_for_update()
            .filter(
                trabajador=trabajador,
                insumo=insumo,
                item_unico=None,
                activo=True,
            )
            .order_by("fecha_entrega")
        )

        restante = cantidad
        for res in resguardos:
            if restante <= 0:
                break
            if res.cantidad <= restante:
                restante -= res.cantidad
                res.activo = False
                res.motivo_cierre = motivo
                res.modificado_por = modificado_por
                res.save()
            else:
                res.cantidad -= restante
                restante = 0
                res.modificado_por = modificado_por
                res.save()

        if restante > 0:
            raise ValidationError(
                f"El trabajador {trabajador.username} no tiene suficiente cantidad de '{insumo.nombre}' en resguardo."
            )


# ==============================================================================
# 4. BAJAS POR EXTRAVÍO, DETERIORO Y BAJA LABORAL DEL TRABAJADOR
# ==============================================================================


@transaction.atomic
def registrar_perdida_y_adeudo(
    *,
    trabajador: Usuario,
    insumo: Insumo,
    almacenista: Usuario,
    item_unico: ItemUnico = None,
    cantidad: int = 1,
    observaciones: str = "",
) -> AdeudoTrabajador:
    """Registra la pérdida de un insumo y genera un adeudo correspondiente al trabajador."""
    _cerrar_o_restar_resguardo(
        trabajador=trabajador,
        insumo=insumo,
        item_unico=item_unico,
        cantidad=cantidad,
        motivo="Baja por pérdida / extravío",
        modificado_por=almacenista,
    )

    if item_unico:
        item = ItemUnico.objects.select_for_update().get(id=item_unico.id)
        item.estatus_ubicacion = ItemUnico.EstatusUbicacion.BAJA_PERDIDA
        item.modificado_por = almacenista
        item.save()
        costo_total = (
            item.costo_compra if item.costo_compra else insumo.precio_referencia
        )
    else:
        costo_total = insumo.precio_referencia * cantidad

    adeudo = AdeudoTrabajador.objects.create(
        trabajador=trabajador,
        insumo=insumo,
        item_unico=item_unico,
        costo_herramienta=costo_total,
        estatus_pago=AdeudoTrabajador.EstatusPago.PENDIENTE,
        observaciones=observaciones,
        creado_por=almacenista,
        modificado_por=almacenista,
    )

    HistorialMovimientoLog.objects.create(
        almacenista=almacenista,
        usuario_origen=trabajador,
        insumo=insumo,
        item_unico=item_unico,
        cantidad=cantidad,
        tipo_accion="BAJA_PERDIDA",
        detalle=f"Extravío reportado. Adeudo generado por ${costo_total}. {observaciones}",
    )
    return adeudo


@transaction.atomic
def registrar_baja_por_rotura(
    *,
    trabajador: Usuario,
    insumo: Insumo,
    almacenista: Usuario,
    item_unico_roto: ItemUnico = None,
    cantidad: int = 1,
    motivo: str = "",
):
    """Registra la baja de un insumo por deterioro o rotura, actualizando resguardos y bitácora."""
    _cerrar_o_restar_resguardo(
        trabajador=trabajador,
        insumo=insumo,
        item_unico=item_unico_roto,
        cantidad=cantidad,
        motivo="Baja por deterioro / rotura",
        modificado_por=almacenista,
    )

    if item_unico_roto:
        item = ItemUnico.objects.select_for_update().get(id=item_unico_roto.id)
        item.estado_fisico = ItemUnico.EstadoFisico.DANADO
        item.estatus_ubicacion = ItemUnico.EstatusUbicacion.BAJA_DETERIORO
        item.modificado_por = almacenista
        item.save()

    HistorialMovimientoLog.objects.create(
        almacenista=almacenista,
        usuario_origen=trabajador,
        insumo=insumo,
        item_unico=item_unico_roto,
        cantidad=cantidad,
        tipo_accion="BAJA_DETERIORO",
        detalle=motivo or "Herramienta dada de baja por rotura/desgaste.",
    )


# Desactiva al trabajador (is_active=False), cancela sus órdenes abiertas
# y convierte cualquier resguardo no devuelto en baja por pérdida + adeudo.
@transaction.atomic
def procesar_baja_trabajador(
    trabajador_id: int, almacenista: Usuario
) -> list[AdeudoTrabajador]:
    """Procesa la baja de un trabajador, cancelando órdenes abiertas y generando adeudos por resguardos no devueltos."""

    trabajador = Usuario.objects.select_for_update().get(id=trabajador_id)

    # 1. Cancelar órdenes pendientes o aprobadas donde participe este trabajador
    ordenes_abiertas = OrdenMovimiento.objects.select_for_update().filter(
        Q(trabajador_origen=trabajador) | Q(trabajador_destino=trabajador),
        estatus__in=[
            OrdenMovimiento.EstatusOrden.PENDIENTE,
            OrdenMovimiento.EstatusOrden.APROBADA,
        ],
    )
    for orden in ordenes_abiertas:
        orden.estatus = OrdenMovimiento.EstatusOrden.CANCELADA
        orden.motivo = f"{orden.motivo} | Cancelada automáticamente por baja del trabajador.".strip(
            " |"
        )
        orden.modificado_por = almacenista
        orden.save()

    # 2. Convertir resguardos no devueltos en adeudos (con select_related)
    resguardos_pendientes = ResguardoActual.objects.select_related(
        "insumo", "item_unico"
    ).filter(trabajador=trabajador, activo=True)
    adeudos_generados = []

    for res in resguardos_pendientes:
        adeudo = registrar_perdida_y_adeudo(
            trabajador=trabajador,
            insumo=res.insumo,
            almacenista=almacenista,
            item_unico=res.item_unico,
            cantidad=res.cantidad,
            observaciones="No devuelto por baja de trabajador.",
        )
        adeudos_generados.append(adeudo)

    trabajador.is_active = False
    trabajador.save()
    return adeudos_generados
