import re
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from ninja import Schema
from pydantic import Field, field_validator

# ==========================================
# Esquemas de Importaciones y Usuarios
# ==========================================


class UsuarioOut(Schema):
    """Esquema de salida para representar la información de un usuario."""

    id: int
    username: str
    first_name: str
    last_name: str
    rol: str
    numero_empleado: str | None = None
    tiene_adeudos_pendientes: bool


class UsuarioAdminOut(Schema):
    """Esquema de salida para representar la información de un usuario con detalles administrativos."""

    id: int
    username: str
    first_name: str
    last_name: str
    email: str
    rol: str
    telefono: str | None = None
    numero_empleado: str | None = None
    is_active: bool
    tiene_adeudos_pendientes: bool


class UsuarioCreateIn(Schema):
    """Esquema de entrada para crear un nuevo usuario."""

    username: str = Field(min_length=3, max_length=100)
    password: str
    first_name: str = ""
    last_name: str = ""
    email: str = ""
    rol: Literal["ADMINISTRADOR", "ALMACENISTA", "TRABAJADOR"] = "TRABAJADOR"
    telefono: str | None = None
    numero_empleado: str | None = None

    @field_validator("telefono")
    @classmethod
    def limpiar_telefono(cls, v: str | None) -> str | None:
        if not v:
            return None
        digitos = re.sub(r"\D", "", v)
        return digitos or None


class UsuarioUpdateIn(Schema):
    """Esquema de entrada para actualizar la información de un usuario existente."""

    first_name: str | None = None
    last_name: str | None = None
    email: str | None = None
    rol: Literal["ADMINISTRADOR", "ALMACENISTA", "TRABAJADOR"] | None = None
    telefono: str | None = None
    numero_empleado: str | None = None
    is_active: bool | None = None
    password: str | None = None

    @field_validator("telefono")
    @classmethod
    def limpiar_telefono(cls, v: str | None) -> str | None:
        if not v:
            return None
        digitos = re.sub(r"\D", "", v)
        return digitos or None


# ==========================================
# Esquemas de Órdenes y Tokens
# ==========================================


class ItemSolicitadoIn(Schema):
    """Esquema de entrada para representar un item solicitado en una orden."""

    insumo_id: int
    cantidad: int = Field(default=1, gt=0)
    item_unico_id: int | None = None
    item_unico_reemplazado_id: int | None = None


class CrearOrdenIn(Schema):
    """Esquema de entrada para crear una nueva orden de movimiento."""

    tipo_movimiento: Literal["ENTREGA", "DEVOLUCION", "TRASPASO", "REEMPLAZO_ROTURA"]
    trabajador_origen_id: int | None = None
    trabajador_destino_id: int | None = None
    items_solicitados: list[ItemSolicitadoIn] = Field(default_factory=list)
    kits_ids: list[int] = Field(default_factory=list)
    motivo: str = ""
    auto_aprobar: bool = False


class CancelarOrdenIn(Schema):
    """Esquema de entrada para cancelar una orden de movimiento."""

    motivo_cancelacion: str = ""


class DetalleOrdenOut(Schema):
    """Esquema de salida para representar el detalle de un item en una orden."""

    id: int
    insumo_id: int
    insumo_nombre: str
    tipo_control: str
    item_unico_id: int | None = None
    numero_serie: str | None = None
    cantidad: int

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre

    @staticmethod
    def resolve_tipo_control(obj):
        return obj.insumo.tipo_control

    @staticmethod
    def resolve_numero_serie(obj):
        return obj.item_unico.numero_serie if obj.item_unico else None


class OrdenOut(Schema):
    """Esquema de salida para representar la información de una orden de movimiento."""

    id: int
    folio: str
    tipo_movimiento: str
    estatus: str
    creado_por_id: int | None = None
    trabajador_origen_id: int | None = None
    trabajador_destino_id: int | None = None
    motivo: str
    token_origen_validado: bool
    token_destino_validado: bool
    fecha_creacion: datetime
    detalles: list[DetalleOrdenOut]

    @staticmethod
    def resolve_folio(obj):
        return str(obj.folio)


class TokenGeneradoOut(Schema):
    """Esquema de salida para representar la información de un token generado para una orden."""

    orden_id: int
    token_origen: str | None = None
    token_origen_expira: datetime | None = None
    token_destino: str | None = None
    token_destino_expira: datetime | None = None


class ValidarTokenIn(Schema):
    """Esquema de entrada para validar un token en una orden."""

    rol_firmante: str
    codigo_ingresado: str
    series_asignadas: dict[int, int] = Field(default_factory=dict)


# ==========================================
# Esquemas de Resguardos y Adeudos
# ==========================================


class ResguardoOut(Schema):
    """Esquema de salida para representar la información de un resguardo de herramientas."""

    id: int
    insumo_id: int
    insumo_nombre: str
    categoria: str
    tipo_control: str
    item_unico_id: int | None = None
    numero_serie: str | None = None
    cantidad: int
    valor_unitario: Decimal
    fecha_entrega: datetime

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre

    @staticmethod
    def resolve_categoria(obj):
        return obj.insumo.categoria

    @staticmethod
    def resolve_tipo_control(obj):
        return obj.insumo.tipo_control

    @staticmethod
    def resolve_numero_serie(obj):
        return obj.item_unico.numero_serie if obj.item_unico else None

    @staticmethod
    def resolve_valor_unitario(obj):
        if obj.item_unico and obj.item_unico.costo_compra:
            return obj.item_unico.costo_compra
        return obj.insumo.precio_referencia


class ReportarPerdidaIn(Schema):
    """Esquema de entrada para reportar la pérdida de herramientas en un resguardo."""

    resguardo_id: int
    cantidad: int | None = None
    observaciones: str = ""


class AdeudoOut(Schema):
    """Esquema de salida para representar la información de un adeudo pendiente de pago."""

    id: int
    insumo_nombre: str
    numero_serie: str | None = None
    costo_herramienta: Decimal
    estatus_pago: str
    fecha_incidente: datetime
    trabajador_nombre: str
    es_etapa_anterior: bool = False

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre

    @staticmethod
    def resolve_numero_serie(obj):
        return obj.item_unico.numero_serie if obj.item_unico else None

    @staticmethod
    def resolve_trabajador_nombre(obj):
        return obj.trabajador.get_full_name() or obj.trabajador.username

    @staticmethod
    def resolve_es_etapa_anterior(obj):
        return bool(
            obj.trabajador.is_active
            and "baja de trabajador" in (obj.observaciones or "").lower()
        )


# ==========================================
# Esquemas de Catálogo, Kits y Series
# ==========================================


class InsumoIn(Schema):
    """Esquema de entrada para representar la información de un insumo."""

    nombre: str
    descripcion: str = ""
    categoria: str
    tipo_control: str
    precio_referencia: Decimal = Field(default=Decimal("0.00"), ge=0)
    stock_minimo: int = Field(default=5, ge=0)
    activo: bool = True


class InsumoOut(Schema):
    """Esquema de salida para representar la información de un insumo."""

    id: int
    nombre: str
    descripcion: str
    categoria: str
    tipo_control: str
    precio_referencia: Decimal
    stock_minimo: int
    activo: bool
    stock_actual: int
    fecha_ultima_compra: date | None = None
    precio_ultima_compra: Decimal | None = None

    @staticmethod
    def resolve_stock_actual(obj):
        if obj.tipo_control == "SERIE":
            return sum(
                1
                for item in obj.items_unicos.all()
                if item.estatus_ubicacion == "EN_ALMACEN"
            )
        stock = getattr(obj, "stock_consumible", None)
        return stock.cantidad_disponible if stock else 0

    @staticmethod
    def resolve_fecha_ultima_compra(obj):
        stock = getattr(obj, "stock_consumible", None)
        return stock.fecha_ultima_compra if stock else None

    @staticmethod
    def resolve_precio_ultima_compra(obj):
        stock = getattr(obj, "stock_consumible", None)
        return stock.precio_ultima_compra if stock else None


class StockConsumibleOut(Schema):
    """Esquema de salida para representar la información del stock de un insumo consumible."""

    id: int
    insumo_id: int
    insumo_nombre: str
    categoria: str
    cantidad_disponible: int
    stock_minimo: int
    fecha_ultima_compra: date | None = None
    precio_ultima_compra: Decimal

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre

    @staticmethod
    def resolve_categoria(obj):
        return obj.insumo.categoria

    @staticmethod
    def resolve_stock_minimo(obj):
        return obj.insumo.stock_minimo


class DetalleKitIn(Schema):
    """Esquema de entrada para representar el detalle de un kit de herramientas."""

    insumo_id: int
    cantidad: int = Field(default=1, gt=0)


class DetalleKitOut(Schema):
    """Esquema de salida para representar el detalle de un kit de herramientas."""

    id: int
    insumo_id: int
    insumo_nombre: str
    cantidad: int

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre


class KitIn(Schema):
    """Esquema de entrada para representar la información de un kit de herramientas."""

    nombre: str
    descripcion: str = ""
    activo: bool = True
    items: list[DetalleKitIn] = Field(default_factory=list)


class KitOut(Schema):
    """Esquema de salida para representar la información de un kit de herramientas."""

    id: int
    nombre: str
    descripcion: str
    activo: bool
    items: list[DetalleKitOut]


class ItemUnicoIn(Schema):
    """Esquema de entrada para representar la información de un item único (herramienta con número de serie)."""

    insumo_id: int
    numero_serie: str = Field(min_length=1)
    estado_fisico: Literal["NUEVO", "BUENO", "DESGASTADO", "DANADO"] = "NUEVO"
    fecha_compra: date | None = None
    costo_compra: Decimal | None = None


class ItemUnicoUpdateIn(Schema):
    """Esquema de entrada para actualizar la información de un item único (herramienta con número de serie)."""

    estado_fisico: str | None = None
    estatus_ubicacion: (
        Literal[
            "EN_ALMACEN",
            "ASIGNADO",
            "EN_RESGUARDO",
            "EN_REPARACION",
            "BAJA_DETERIORO",
            "BAJA_PERDIDA",
        ]
        | None
    ) = None
    costo_compra: Decimal | None = None


class ItemUnicoOut(Schema):
    """Esquema de salida para representar la información de un item único (herramienta con número de serie)."""

    id: int
    insumo_id: int
    insumo_nombre: str
    numero_serie: str
    estado_fisico: str
    estatus_ubicacion: str
    fecha_compra: date | None = None
    costo_compra: Decimal | None = None

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre


class EntradaConsumibleIn(Schema):
    """Esquema de entrada para registrar la entrada de un insumo consumible al inventario."""

    insumo_id: int
    cantidad_sumar: int = Field(gt=0)
    fecha_ultima_compra: date | None = None
    precio_ultima_compra: Decimal | None = Field(default=None, ge=0)


# ==========================================
# Esquemas de Operaciones de Oficina, Historial y Errores
# ==========================================


class SaldarAdeudoIn(Schema):
    """Esquema de entrada para saldar un adeudo pendiente de pago."""

    observaciones: str = "Pagado en oficina"


class ReportarRoturaIn(Schema):
    """Esquema de entrada para reportar la rotura de un item único."""

    resguardo_id: int
    cantidad: int = Field(default=1, gt=0)
    motivo: str = ""


class OrdenOficinaOut(OrdenOut):
    """Esquema de salida para representar la información de una orden de movimiento en oficina."""

    creado_por_id: int | None = None
    creado_por_nombre: str | None = None
    trabajador_origen_nombre: str | None = None
    trabajador_destino_nombre: str | None = None
    almacenista_nombre: str | None = None
    foto_evidencia: str | None = None

    @staticmethod
    def resolve_creado_por_nombre(obj):
        if obj.creado_por:
            return obj.creado_por.get_full_name() or obj.creado_por.username
        return None

    @staticmethod
    def resolve_trabajador_origen_nombre(obj):
        if obj.trabajador_origen:
            return (
                obj.trabajador_origen.get_full_name() or obj.trabajador_origen.username
            )
        return None

    @staticmethod
    def resolve_trabajador_destino_nombre(obj):
        if obj.trabajador_destino:
            return (
                obj.trabajador_destino.get_full_name()
                or obj.trabajador_destino.username
            )
        return None

    @staticmethod
    def resolve_almacenista_nombre(obj):
        if obj.almacenista:
            return obj.almacenista.get_full_name() or obj.almacenista.username
        return None

    @staticmethod
    def resolve_foto_evidencia(obj, context):
        if not obj.foto_evidencia:
            return None
        return obj.foto_evidencia.url


class RechazarOrdenIn(Schema):
    """Esquema de entrada para rechazar una orden de movimiento."""

    motivo_rechazo: str = Field(min_length=5)


class HistorialLogOut(Schema):
    """Esquema de salida para representar un registro en el historial de movimientos."""

    id: int
    fecha_hora: datetime
    tipo_accion: str
    insumo_nombre: str
    numero_serie: str | None = None
    cantidad: int
    almacenista_nombre: str
    usuario_origen_nombre: str | None = None
    usuario_destino_nombre: str | None = None
    detalle: str
    tokens_utilizados: str

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre

    @staticmethod
    def resolve_numero_serie(obj):
        return obj.item_unico.numero_serie if obj.item_unico else None

    @staticmethod
    def resolve_almacenista_nombre(obj):
        return obj.almacenista.get_full_name() or obj.almacenista.username

    @staticmethod
    def resolve_usuario_origen_nombre(obj):
        if obj.usuario_origen:
            return obj.usuario_origen.get_full_name() or obj.usuario_origen.username
        return None

    @staticmethod
    def resolve_usuario_destino_nombre(obj):
        if obj.usuario_destino:
            return obj.usuario_destino.get_full_name() or obj.usuario_destino.username
        return None


class ErrorOut(Schema):
    """Esquema de salida para representar un error en la API."""

    detail: str
