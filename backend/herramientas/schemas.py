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


class CancelarOrdenIn(Schema):
    motivo_cancelacion: str = ""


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
    creado_por_id: Optional[int] = None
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
    series_asignadas: dict[int, int] = {}


# ==========================================
# ESQUEMAS DE RESGUARDO Y ADEUDOS (TRABAJADOR)
# ==========================================
class ResguardoOut(Schema):
    id: int
    insumo_id: int
    insumo_nombre: str
    tipo_control: str
    categoria: str
    item_unico_id: Optional[int] = None
    numero_serie: Optional[str] = None
    cantidad: int
    valor_unitario: Decimal
    fecha_entrega: datetime

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre

    @staticmethod
    def resolve_tipo_control(obj):
        return obj.insumo.tipo_control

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
    cantidad: Optional[int] = None
    observaciones: str = ""


class AdeudoOut(Schema):
    id: int
    insumo_nombre: str
    numero_serie: Optional[str] = None
    costo_herramienta: Decimal
    estatus_pago: str
    fecha_incidente: datetime
    trabajador_nombre: str

    @staticmethod
    def resolve_insumo_nombre(obj):
        return obj.insumo.nombre

    @staticmethod
    def resolve_numero_serie(obj):
        return obj.item_unico.numero_serie if obj.item_unico else None

    @staticmethod
    def resolve_trabajador_nombre(obj):
        return obj.trabajador.get_full_name() or obj.trabajador.username


class ErrorOut(Schema):
    detail: str


# ==========================================
# ESQUEMAS DE CATÁLOGO E INVENTARIO (OFICINA)
# ==========================================
class InsumoIn(Schema):
    nombre: str
    descripcion: str = ""
    categoria: str
    tipo_control: str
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
        if obj.tipo_control == "SERIE":
            return obj.items_unicos.filter(estatus_ubicacion="EN_ALMACEN").count()
        stock = getattr(obj, "stock_consumible", None)
        return stock.cantidad_disponible if stock else 0


class StockConsumibleOut(Schema):
    id: int
    insumo_id: int
    insumo_nombre: str
    categoria: str
    cantidad_disponible: int
    stock_minimo: int
    fecha_ultima_compra: Optional[date] = None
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


class UsuarioAdminOut(Schema):
    id: int
    username: str
    first_name: str
    last_name: str
    email: str
    rol: str
    telefono: Optional[str] = None
    numero_empleado: Optional[str] = None
    is_active: bool
    tiene_adeudos_pendientes: bool


class UsuarioCreateIn(Schema):
    username: str
    password: str
    first_name: str = ""
    last_name: str = ""
    email: str = ""
    rol: str = "TRABAJADOR"  # 'ADMINISTRADOR', 'ALMACENISTA', 'TRABAJADOR'
    telefono: Optional[str] = None
    numero_empleado: Optional[str] = None


class UsuarioUpdateIn(Schema):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[str] = None
    rol: Optional[str] = None
    telefono: Optional[str] = None
    numero_empleado: Optional[str] = None
    password: Optional[str] = None  # Opcional: solo si se desea restablecer clave


class OrdenOficinaOut(OrdenOut):
    trabajador_origen_nombre: Optional[str] = None
    trabajador_destino_nombre: Optional[str] = None
    almacenista_nombre: Optional[str] = None
    foto_evidencia: Optional[str] = None

    @staticmethod
    def resolve_trabajador_origen_nombre(obj):
        if obj.trabajador_origen:
            return obj.trabajador_origen.get_full_name() or obj.trabajador_origen.username
        return None

    @staticmethod
    def resolve_trabajador_destino_nombre(obj):
        if obj.trabajador_destino:
            return obj.trabajador_destino.get_full_name() or obj.trabajador_destino.username
        return None

    @staticmethod
    def resolve_almacenista_nombre(obj):
        if obj.almacenista:
            return obj.almacenista.get_full_name() or obj.almacenista.username
        return None

    @staticmethod
    def resolve_foto_evidencia(obj):
        return obj.foto_evidencia.url if obj.foto_evidencia else None


class RechazarOrdenIn(Schema):
    motivo_rechazo: str


class HistorialLogOut(Schema):
    id: int
    fecha_hora: datetime
    tipo_accion: str
    insumo_nombre: str
    numero_serie: Optional[str] = None
    cantidad: int
    almacenista_nombre: str
    usuario_origen_nombre: Optional[str] = None
    usuario_destino_nombre: Optional[str] = None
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
