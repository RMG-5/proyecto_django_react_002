import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useInvalidate, useCustomMutation } from "@refinedev/core";
import {
  Table,
  Button,
  Space,
  Tag,
  Typography,
  Card,
  Popconfirm,
  Tooltip,
  App,
} from "antd";
import {
  EditOutlined,
  UserDeleteOutlined,
  WarningOutlined,
  FileExcelOutlined,
  UndoOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import api from "../../api/axios";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useTablePagination } from "../../hooks/useTablePagination";
import { formatearTelefonoDisplay } from "../../utils/formatters";
import { UsuariosFiltros } from "./components/UsuariosFiltros";
import { ModalUsuarioForm } from "./components/ModalUsuarioForm";
import { ModalAuditoriaResguardo } from "./components/ModalAuditoriaResguardo";
import { ModalBajaUsuario } from "./components/ModalBajaUsuario";
import type { UsuarioAdmin } from "../../types/models";

const { Title } = Typography;

const MAPA_ROL: Record<string, { color: string; texto: string }> = {
  ADMINISTRADOR: { color: "purple", texto: "Administrador" },
  ALMACENISTA: { color: "blue", texto: "Almacenista" },
  TRABAJADOR: { color: "default", texto: "Trabajador" },
};

export function UsuariosList() {
  const { message } = App.useApp();
  const invalidate = useInvalidate();
  const paginationConfig = useTablePagination(10);

  const { tableProps } = useTable<UsuarioAdmin>({
    resource: "oficina/usuarios",
    pagination: { mode: "off" },
    syncWithLocation: false,
  });

  const { mutate: reactivarMutate } = useCustomMutation();

  const [busqueda, setBusqueda] = useState("");
  const [filtroRol, setFiltroRol] = useState<string | null>(null);
  const [soloActivos, setSoloActivos] = useState<boolean>(true);

  const [modalFormOpen, setModalFormOpen] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState<UsuarioAdmin | null>(
    null,
  );
  const [usuarioAuditar, setUsuarioAuditar] = useState<UsuarioAdmin | null>(
    null,
  );
  const [usuarioBaja, setUsuarioBaja] = useState<UsuarioAdmin | null>(null);

  const reactivarUsuario = (id: number) => {
    reactivarMutate(
      { url: `/oficina/usuarios/${id}/reactivar`, method: "post", values: {} },
      {
        onSuccess: () => {
          message.success("Empleado reactivado correctamente");
          invalidate({ resource: "oficina/usuarios", invalidates: ["list"] });
        },
        onError: () => message.error("No se pudo reactivar al usuario"),
      },
    );
  };

  const descargarResguardoExcel = async (trabajador: UsuarioAdmin) => {
    try {
      const response = await api.get(
        `/oficina/reportes/excel?tipo=resguardos&trabajador_id=${trabajador.id}`,
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `Resguardo_${trabajador.username}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      message.error("No se pudo descargar el reporte de resguardo");
    }
  };

  const datosFiltrados = (tableProps.dataSource || []).filter((u) => {
    const nombreCompleto =
      `${u.first_name} ${u.last_name} ${u.username} ${u.numero_empleado || ""}`.toLowerCase();
    return (
      nombreCompleto.includes(busqueda.toLowerCase()) &&
      (!filtroRol || u.rol === filtroRol) &&
      (!soloActivos || u.is_active)
    );
  });

  return (
    <Card>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <Title level={4} style={{ margin: 0 }}>
          Directorio de Personal y Roles
        </Title>
        <UsuariosFiltros
          busqueda={busqueda}
          onBusquedaChange={setBusqueda}
          filtroRol={filtroRol}
          onFiltroRolChange={setFiltroRol}
          soloActivos={soloActivos}
          onSoloActivosChange={setSoloActivos}
          onNuevoUsuario={() => {
            setUsuarioEditando(null);
            setModalFormOpen(true);
          }}
        />
      </div>

      <ResponsiveTable
        loading={tableProps.loading}
        dataSource={datosFiltrados}
        rowKey="id"
        pagination={paginationConfig}
      >
        <Table.Column
          dataIndex="numero_empleado"
          title="No. Emp."
          width={120}
          minWidth={100}
          align="center"
          render={(num) => num || "—"}
        />
        <Table.Column
          title="Nombre Completo"
          width={500}
          minWidth={200}
          render={(_, record: UsuarioAdmin) => {
            const telDisplay = formatearTelefonoDisplay(record.telefono);
            return (
              <div>
                <strong>
                  {record.first_name || record.last_name
                    ? `${record.first_name} ${record.last_name}`.trim()
                    : record.username}
                </strong>
                <div style={{ fontSize: 12, color: "#8c8c8c" }}>
                  @{record.username} {telDisplay ? `• ${telDisplay}` : ""}
                </div>
              </div>
            );
          }}
        />
        <Table.Column
          dataIndex="rol"
          title="Rol"
          width={250}
          minWidth={120}
          align="center"
          render={(rol) => {
            const info = MAPA_ROL[rol] || { color: "default", texto: rol };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />
        <Table.Column
          title="Estatus / Adeudos"
          width={250}
          minWidth={120}
          align="center"
          render={(_, record: UsuarioAdmin) => (
            <Space wrap>
              {record.is_active ? (
                <Tag color="success">Activo</Tag>
              ) : (
                <Tag color="default">Baja / Inactivo</Tag>
              )}
              {record.tiene_adeudos_pendientes && (
                <Tooltip title="Este empleado tiene adeudos pendientes por liquidar.">
                  <Tag color="error" icon={<WarningOutlined />}>
                    <strong>Con Adeudo</strong>
                  </Tag>
                </Tooltip>
              )}
            </Space>
          )}
        />
        <Table.Column
          title="Acciones"
          width={250}
          minWidth={150}
          align="center"
          render={(_, record: UsuarioAdmin) => (
            <Space>
              <Button
                size="small"
                icon={<ToolOutlined />}
                title="Auditar resguardo"
                onClick={() => setUsuarioAuditar(record)}
              />
              <Button
                size="small"
                color="green"
                variant="outlined"
                icon={<FileExcelOutlined />}
                title="Descargar resguardo Excel"
                onClick={() => descargarResguardoExcel(record)}
              />
              <Button
                size="small"
                icon={<EditOutlined />}
                title="Editar empleado"
                onClick={() => {
                  setUsuarioEditando(record);
                  setModalFormOpen(true);
                }}
              />
              {record.is_active ? (
                <Button
                  size="small"
                  danger
                  icon={<UserDeleteOutlined />}
                  title="Procesar baja laboral"
                  onClick={() => setUsuarioBaja(record)}
                />
              ) : (
                <Popconfirm
                  title="¿Reactivar a este empleado?"
                  description={
                    record.tiene_adeudos_pendientes
                      ? "Nota: Este trabajador conserva adeudos pendientes de su etapa laboral anterior."
                      : "El empleado volverá a tener acceso al sistema."
                  }
                  okText="Sí, reactivar"
                  cancelText="Cancelar"
                  onConfirm={() => reactivarUsuario(record.id)}
                >
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    icon={<UndoOutlined />}
                    title="Reactivar empleado"
                  />
                </Popconfirm>
              )}
            </Space>
          )}
        />
      </ResponsiveTable>

      <ModalUsuarioForm
        open={modalFormOpen}
        usuarioEditando={usuarioEditando}
        onClose={() => setModalFormOpen(false)}
      />
      <ModalAuditoriaResguardo
        usuario={usuarioAuditar}
        onClose={() => setUsuarioAuditar(null)}
      />
      <ModalBajaUsuario
        usuario={usuarioBaja}
        onClose={() => setUsuarioBaja(null)}
      />
    </Card>
  );
}
