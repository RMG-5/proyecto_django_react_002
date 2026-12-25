import React from "react";
import { Space, Input, Select, Button } from "antd";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons";

interface OrdenesFiltrosProps {
  busqueda: string;
  onBusquedaChange: (val: string) => void;
  filtroTipo: string | null;
  onFiltroTipoChange: (val: string | null) => void;
  filtroEstatus: string | null;
  onFiltroEstatusChange: (val: string | null) => void;
  onNuevaOrden: () => void;
}

export const OrdenesFiltros: React.FC<OrdenesFiltrosProps> = ({
  busqueda,
  onBusquedaChange,
  filtroTipo,
  onFiltroTipoChange,
  filtroEstatus,
  onFiltroEstatusChange,
  onNuevaOrden,
}) => {
  return (
    <Space wrap>
      <Input
        placeholder="Buscar orden o trabajador..."
        prefix={<SearchOutlined />}
        allowClear
        value={busqueda}
        onChange={(e) => onBusquedaChange(e.target.value)}
        style={{ width: 210 }}
      />
      <Select
        allowClear
        placeholder="Tipo movimiento"
        style={{ width: 165 }}
        value={filtroTipo}
        onChange={(val) => onFiltroTipoChange(val || null)}
        options={[
          { value: "ENTREGA", label: "Entrega" },
          { value: "DEVOLUCION", label: "Devolución" },
          { value: "TRASPASO", label: "Traspaso" },
          { value: "REEMPLAZO_ROTURA", label: "Reemplazo Rotura" },
        ]}
      />
      <Select
        allowClear
        placeholder="Estatus"
        style={{ width: 185 }}
        value={filtroEstatus}
        onChange={(val) => onFiltroEstatusChange(val || null)}
        options={[
          { value: "PENDIENTE", label: "Pendiente de Aprobación" },
          { value: "APROBADA", label: "Aprobada (En Almacén)" },
          { value: "COMPLETADA", label: "Completada y Firmada" },
          { value: "RECHAZADA", label: "Rechazada" },
          { value: "CANCELADA", label: "Cancelada" },
        ]}
      />
      <Button type="primary" icon={<PlusOutlined />} onClick={onNuevaOrden}>
        Nueva Asignación / Kit
      </Button>
    </Space>
  );
};
