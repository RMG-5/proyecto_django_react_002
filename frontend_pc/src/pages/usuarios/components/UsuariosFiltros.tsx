import React from "react";
import { Space, Input, Select, Button } from "antd";
import { UserAddOutlined, SearchOutlined } from "@ant-design/icons";

interface UsuariosFiltrosProps {
  busqueda: string;
  onBusquedaChange: (val: string) => void;
  filtroRol: string | null;
  onFiltroRolChange: (val: string | null) => void;
  soloActivos: boolean;
  onSoloActivosChange: (val: boolean) => void;
  onNuevoUsuario: () => void;
}

export const UsuariosFiltros: React.FC<UsuariosFiltrosProps> = ({
  busqueda,
  onBusquedaChange,
  filtroRol,
  onFiltroRolChange,
  soloActivos,
  onSoloActivosChange,
  onNuevoUsuario,
}) => {
  return (
    <Space wrap>
      <Input
        placeholder="Buscar nombre, usuario o No. Emp..."
        prefix={<SearchOutlined />}
        allowClear
        value={busqueda}
        onChange={(e) => onBusquedaChange(e.target.value)}
        style={{ width: 250 }}
      />
      <Select
        allowClear
        placeholder="Filtrar por rol"
        style={{ width: 170 }}
        value={filtroRol}
        onChange={(val) => onFiltroRolChange(val || null)}
        options={[
          { value: "ADMINISTRADOR", label: "Administrador" },
          { value: "ALMACENISTA", label: "Almacenista" },
          { value: "TRABAJADOR", label: "Trabajador" },
        ]}
      />
      <Select
        style={{ width: 175 }}
        value={soloActivos}
        onChange={onSoloActivosChange}
        options={[
          { value: true, label: "Solo Activos" },
          { value: false, label: "Todos (Incluir Bajas)" },
        ]}
      />
      <Button type="primary" icon={<UserAddOutlined />} onClick={onNuevoUsuario}>
        Nuevo Empleado
      </Button>
    </Space>
  );
};
