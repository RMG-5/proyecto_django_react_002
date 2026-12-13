from datetime import datetime, date
from decimal import Decimal
from typing import Optional
from ninja import Schema


# ==========================================
# ESQUEMAS DE AUTENTICACIÓN Y USUARIO
# ==========================================
class UsuarioOut(Schema):
    id: int
    username: str
    first_name: str
    last_name: str
    rol: str
    numero_empleado: Optional[str] = None
    tiene_adeudos_pendientes: bool


# ==========================================
# ESQUEMAS DE ÓRDENES Y MOVIMIENTOS
# ==========================================
class ItemSolicitadoIn(Schema):
    insumo_id: int
    cantidad: int = 1
    item_unico_id: Optional[int] = None


class CrearOrdenIn(Schema):
    tipo_movimiento: str  # 'ENTREGA', 'DEVOLUCION', 'TRASPASO', 'REEMPLAZO_ROTURA'
    trabajador_origen_id: Optional[int] = None
    trabajador_destino_id: Optional[int] = None
    items_solicitados: list[ItemSolicitadoIn] = []
    kits_ids: list[int] = []
    motivo: str = ""
    auto_aprobar: bool = False


class DetalleOrdenOut(Schema):
    id: int
    insumo_id: int
    insumo_nombre: str
    tipo_control: str
    item_unico_id: Optional[int] = None
    numero_serie: Optional[str] = None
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
    id: int
    folio: str
    tipo_movimiento: str
    estatus: str
    trabajador_origen_id: Optional[int] = None
    trabajador_destino_id: Optional[int] = None
    motivo: str
    token_origen_validado: bool
    token_destino_validado: bool
    fecha_creacion: datetime
    detalles: list[DetalleOrdenOut]

    @staticmethod
    def resolve_folio(obj):
        return str(obj.folio)


# ==========================================
# ESQUEMAS DE TOKENS Y VALIDACIÓN EN CAMPO
# ==========================================
class TokenGeneradoOut(Schema):
    orden_id: int
    token_origen: Optional[str] = None
    token_origen_expira: Optional[datetime] = None
    token_destino: Optional[str] = None
    token_destino_expira: Optional[datetime] = None


class ValidarTokenIn(Schema):
    rol_firmante: str  # 'ORIGEN' o 'DESTINO'
    codigo_ingresado: str
    # Mapa opcional {detalle_orden_id: item_unico_id} para cuando el almacenista escanea series en campo
    series_asignadas: dict[int, int] = {}


# ==========================================
# ESQUEMAS DE RESGUARDO Y ADEUDOS (TRABAJADOR)
# ==========================================
class ResguardoOut(Schema):
    id: int
    insumo_nombre: str
    categoria: str
    numero_serie: Optional[str] = None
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
    def resolve_numero_serie(obj):
        return obj.item_unico.numero_serie if obj.item_unico else None

    @staticmethod
    def resolve_valor_unitario(obj):
        if obj.item_unico and obj.item_unico.costo_compra:
            return obj.item_unico.costo_compra
        return obj.insumo.precio_referencia


class ReportarPerdidaIn(Schema):
    resguardo_id: int
    observaciones: str = ""


class AdeudoOut(Schema):
    id: int
    insumo_nombre: str
    numero_serie: Optional[str] = None
    costo_herramienta: Decimal
    estatus_pago: str
    fecha_incidente: datetime

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre

    @staticmethod
    def resolve_numero_serie(obj):
        return obj.item_unico.numero_serie if obj.item_unico else None


class ErrorOut(Schema):
    detail: str


# ==========================================
# ESQUEMAS DE CATÁLOGO E INVENTARIO (OFICINA)
# ==========================================
class InsumoIn(Schema):
    nombre: str
    descripcion: str = ""
    categoria: str        # 'EQUIPO_SEGURIDAD', 'HERRAMIENTA', 'CONSUMIBLE'
    tipo_control: str     # 'SERIE', 'CANTIDAD'
    precio_referencia: Decimal = Decimal("0.00")
    stock_minimo: int = 5
    activo: bool = True


class InsumoOut(Schema):
    id: int
    nombre: str
    descripcion: str
    categoria: str
    tipo_control: str
    precio_referencia: Decimal
    stock_minimo: int
    activo: bool
    stock_actual: int

    @staticmethod
    def resolve_stock_actual(obj):
        """Calcula dinámicamente cuánto hay disponible en almacén."""
        if obj.tipo_control == "SERIE":
            return obj.items_unicos.filter(estatus_ubicacion="EN_ALMACEN").count()
        stock = getattr(obj, "stock_consumible", None)
        return stock.cantidad_disponible if stock else 0


class DetalleKitIn(Schema):
    insumo_id: int
    cantidad: int = 1


class KitIn(Schema):
    nombre: str
    descripcion: str = ""
    activo: bool = True
    items: list[DetalleKitIn] = []


class DetalleKitOut(Schema):
    id: int
    insumo_id: int
    insumo_nombre: str
    cantidad: int

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre


class KitOut(Schema):
    id: int
    nombre: str
    descripcion: str
    activo: bool
    items: list[DetalleKitOut]


class ItemUnicoIn(Schema):
    insumo_id: int
    numero_serie: str
    estado_fisico: str = "NUEVO"
    fecha_compra: Optional[date] = None
    costo_compra: Optional[Decimal] = None


class ItemUnicoUpdateIn(Schema):
    estado_fisico: Optional[str] = None
    estatus_ubicacion: Optional[str] = None
    costo_compra: Optional[Decimal] = None


class ItemUnicoOut(Schema):
    id: int
    insumo_id: int
    insumo_nombre: str
    numero_serie: str
    estado_fisico: str
    estatus_ubicacion: str
    fecha_compra: Optional[date] = None
    costo_compra: Optional[Decimal] = None

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre


class EntradaConsumibleIn(Schema):
    insumo_id: int
    cantidad_sumar: int
    fecha_ultima_compra: Optional[date] = None
    precio_ultima_compra: Optional[Decimal] = None


class SaldarAdeudoIn(Schema):
    observaciones: str = "Pagado en oficina"


class ReportarRoturaIn(Schema):
    resguardo_id: int
    cantidad: int = 1
    motivo: str = ""
