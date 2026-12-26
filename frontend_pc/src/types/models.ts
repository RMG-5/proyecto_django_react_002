export type CategoriaInsumo =
  | "EQUIPO DE SEGURIDAD"
  | "HERRAMIENTA MENOR"
  | "CONSUMIBLE";

export type TipoControl = "SERIE" | "CANTIDAD";

export type EstadoFisico = "NUEVO" | "BUENO" | "DESGASTADO" | "DANADO";

export type EstatusUbicacion =
  | "EN_ALMACEN"
  | "ASIGNADO"
  | "EN_REPARACION"
  | "BAJA_DETERIORO"
  | "BAJA_PERDIDA";

export type TipoMovimiento =
  | "ENTREGA"
  | "DEVOLUCION"
  | "TRASPASO"
  | "REEMPLAZO_ROTURA";

export type EstatusOrden =
  | "PENDIENTE"
  | "APROBADA"
  | "COMPLETADA"
  | "RECHAZADA"
  | "CANCELADA";

export type RolUsuario = "ADMINISTRADOR" | "ALMACENISTA" | "TRABAJADOR";

export interface Insumo {
  id: number;
  nombre: string;
  descripcion: string;
  categoria: CategoriaInsumo;
  tipo_control: TipoControl;
  precio_referencia: string | number;
  stock_minimo: number;
  activo: boolean;
  stock_actual: number;
  fecha_ultima_compra?: string | null;
  precio_ultima_compra?: string | number | null;
}

export interface DetalleKit {
  id?: number;
  insumo_id: number;
  insumo_nombre?: string;
  cantidad: number;
}

export interface Kit {
  id: number;
  nombre: string;
  descripcion: string;
  activo: boolean;
  items: DetalleKit[];
}

export interface ItemUnico {
  id: number;
  insumo_id: number;
  insumo_nombre: string;
  numero_serie: string;
  estado_fisico: EstadoFisico;
  estatus_ubicacion: EstatusUbicacion;
  fecha_compra: string | null;
  costo_compra: string | number | null;
}

export interface DetalleOrden {
  id: number;
  insumo_id: number;
  insumo_nombre: string;
  tipo_control: TipoControl;
  item_unico_id: number | null;
  numero_serie: string | null;
  cantidad: number;
}

export interface OrdenOficina {
  id: number;
  folio: string;
  creado_por_id: number | null;
  creado_por_nombre: string | null;
  tipo_movimiento: TipoMovimiento;
  estatus: EstatusOrden;
  trabajador_origen_id: number | null;
  trabajador_origen_nombre: string | null;
  trabajador_destino_id: number | null;
  trabajador_destino_nombre: string | null;
  almacenista_nombre: string | null;
  motivo: string;
  foto_evidencia: string | null;
  fecha_creacion: string;
  detalles: DetalleOrden[];
}

export interface UsuarioAdmin {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  rol: RolUsuario;
  telefono: string | null;
  numero_empleado: string | null;
  is_active: boolean;
  tiene_adeudos_pendientes: boolean;
}

export interface ResguardoEmpleado {
  id: number;
  insumo_id?: number;
  insumo_nombre: string;
  numero_serie: string | null;
  cantidad: number;
  valor_unitario: string | number;
}

export interface AdeudoOficina {
  id: number;
  trabajador_nombre?: string;
  insumo_nombre: string;
  numero_serie: string | null;
  costo_herramienta: string | number;
  estatus_pago: "PENDIENTE" | "PAGADO";
  fecha_incidente: string;
  es_etapa_anterior?: boolean;
}

export interface HistorialLog {
  id: number;
  fecha_hora: string;
  tipo_accion: TipoMovimiento | "BAJA_PERDIDA" | "BAJA_DETERIORO";
  insumo_nombre: string;
  numero_serie: string | null;
  cantidad: number;
  almacenista_nombre: string;
  usuario_origen_nombre: string | null;
  usuario_destino_nombre: string | null;
  detalle: string;
  tokens_utilizados: string;
}
