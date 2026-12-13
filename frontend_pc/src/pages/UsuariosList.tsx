import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useCreate, useUpdate, useInvalidate } from "@refinedev/core";
import {
  Table,
  Button,
  Space,
  Tag,
  Modal,
  Form,
  Input,
  Select,
  Typography,
  Card,
  Alert,
  List,
  App,
} from "antd";
import {
  UserAddOutlined,
  EditOutlined,
  UserDeleteOutlined,
  SearchOutlined,
  WarningOutlined,
  FileExcelOutlined,
} from "@ant-design/icons";
import api from "../api/axios";

const { Title, Text } = Typography;

export interface UsuarioAdmin {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  rol: "ADMINISTRADOR" | "ALMACENISTA" | "TRABAJADOR";
  telefono: string | null;
  numero_empleado: string | null;
  is_active: boolean;
  tiene_adeudos_pendientes: boolean;
}

interface ResguardoEmpleado {
  id: number;
  insumo_nombre: string;
  numero_serie: string | null;
  cantidad: number;
  valor_unitario: string | number;
}

export function UsuariosList() {
  const { message } = App.useApp();
  const invalidate = useInvalidate();

  // 1. Tabla principal conectada a GET /api/oficina/usuarios
  const { tableProps } = useTable<UsuarioAdmin>({
    resource: "oficina/usuarios",
    syncWithLocation: false,
  });

  // 2. Mutaciones de Refine
  const { mutate: crearUsuario, isPending: creando } = useCreate();
  const { mutate: actualizarUsuario, isPending: actualizando } = useUpdate();

  // Filtros en pantalla
  const [busqueda, setBusqueda] = useState("");
  const [filtroRol, setFiltroRol] = useState<string | null>(null);
  const [soloActivos, setSoloActivos] = useState<boolean>(true);

  // Modal Alta / Edición de Usuario
  const [modalCrudOpen, setModalCrudOpen] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState<UsuarioAdmin | null>(
    null,
  );
  const [formCrud] = Form.useForm();

  // Modal Protocolo de Baja Laboral
  const [modalBajaOpen, setModalBajaOpen] = useState(false);
  const [usuarioBaja, setUsuarioBaja] = useState<UsuarioAdmin | null>(null);
  const [resguardosBaja, setResguardosBaja] = useState<ResguardoEmpleado[]>([]);
  const [cargandoResguardos, setCargandoResguardos] = useState(false);
  const [procesandoBaja, setProcesandoBaja] = useState(false);

  // Abrir modal para crear
  const abrirCrear = () => {
    setUsuarioEditando(null);
    formCrud.resetFields();
    formCrud.setFieldsValue({ rol: "TRABAJADOR" });
    setModalCrudOpen(true);
  };

  // Abrir modal para editar
  const abrirEditar = (record: UsuarioAdmin) => {
    setUsuarioEditando(record);
    formCrud.setFieldsValue({
      username: record.username,
      first_name: record.first_name,
      last_name: record.last_name,
      email: record.email,
      rol: record.rol,
      telefono: record.telefono,
      numero_empleado: record.numero_empleado,
      password: "", // Vacío: solo se envía si el admin escribe una nueva clave
    });
    setModalCrudOpen(true);
  };

  // Guardar Alta o Edición
  const guardarUsuario = (values: any) => {
    if (usuarioEditando) {
      const payload: any = {
        first_name: values.first_name || "",
        last_name: values.last_name || "",
        email: values.email || "",
        rol: values.rol,
        telefono: values.telefono || null,
        numero_empleado: values.numero_empleado || null,
      };
      if (values.password && values.password.trim()) {
        payload.password = values.password.trim();
      }

      actualizarUsuario(
        {
          resource: "oficina/usuarios",
          id: usuarioEditando.id,
          values: payload,
        },
        {
          onSuccess: () => {
            message.success("Datos del empleado actualizados");
            setModalCrudOpen(false);
          },
          onError: (err: any) => {
            message.error(
              err?.response?.data?.detail || "Error al actualizar usuario",
            );
          },
        },
      );
    } else {
      crearUsuario(
        {
          resource: "oficina/usuarios",
          values: {
            username: values.username.trim(),
            password: values.password,
            first_name: values.first_name || "",
            last_name: values.last_name || "",
            email: values.email || "",
            rol: values.rol,
            telefono: values.telefono || null,
            numero_empleado: values.numero_empleado || null,
          },
        },
        {
          onSuccess: () => {
            message.success("Empleado registrado correctamente");
            setModalCrudOpen(false);
          },
          onError: (err: any) => {
            message.error(
              err?.response?.data?.detail || "Error al crear usuario",
            );
          },
        },
      );
    }
  };

  // Iniciar Protocolo de Baja: consulta primero si tiene herramienta asignada
  const abrirProtocoloBaja = async (record: UsuarioAdmin) => {
    setUsuarioBaja(record);
    setResguardosBaja([]);
    setModalBajaOpen(true);
    setCargandoResguardos(true);
    try {
      const { data } = await api.get<ResguardoEmpleado[]>(
        `/trabajadores/${record.id}/resguardo`,
      );
      setResguardosBaja(data);
    } catch {
      message.error("No se pudo verificar el resguardo del trabajador");
    } finally {
      setCargandoResguardos(false);
    }
  };

  // Ejecutar Baja Definitiva (desactiva usuario y convierte no devueltos en adeudos)
  const confirmarBaja = async () => {
    if (!usuarioBaja) return;
    setProcesandoBaja(true);
    try {
      const { data: adeudosGenerados } = await api.post(
        `/usuarios/${usuarioBaja.id}/baja`,
      );
      if (adeudosGenerados.length > 0) {
        message.warning(
          `Baja procesada. Se generaron ${adeudosGenerados.length} adeudo(s) por equipo no devuelto.`,
        );
      } else {
        message.success("Baja procesada sin adeudos pendientes.");
      }
      setModalBajaOpen(false);
      invalidate({ resource: "oficina/usuarios", invalidates: ["list"] });
    } catch (err: any) {
      message.error(err.response?.data?.detail || "Error al procesar la baja");
    } finally {
      setProcesandoBaja(false);
    }
  };

  // Descargar Excel de resguardos de un trabajador específico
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

  // Filtrado combinado
  const datosFiltrados = (tableProps.dataSource || []).filter((u) => {
    const nombreCompleto = `${u.first_name} ${u.last_name} ${u.username} ${
      u.numero_empleado || ""
    }`.toLowerCase();
    const coincideTexto = nombreCompleto.includes(busqueda.toLowerCase());
    const coincideRol = !filtroRol || u.rol === filtroRol;
    const coincideActivo = !soloActivos || u.is_active;
    return coincideTexto && coincideRol && coincideActivo;
  });

  return (
    <Card>
      {/* CABECERA Y FILTROS */}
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

        <Space wrap>
          <Input
            placeholder="Buscar nombre, usuario o No. Emp..."
            prefix={<SearchOutlined />}
            allowClear
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ width: 250 }}
          />
          <Select
            allowClear
            placeholder="Filtrar por rol"
            style={{ width: 170 }}
            value={filtroRol}
            onChange={(val) => setFiltroRol(val || null)}
            options={[
              { value: "ADMINISTRADOR", label: "Administrador" },
              { value: "ALMACENISTA", label: "Almacenista" },
              { value: "TRABAJADOR", label: "Trabajador" },
            ]}
          />
          <Select
            style={{ width: 150 }}
            value={soloActivos}
            onChange={(val) => setSoloActivos(val)}
            options={[
              { value: true, label: "Solo Activos" },
              { value: false, label: "Todos (Incluir Bajas)" },
            ]}
          />
          <Button
            type="primary"
            icon={<UserAddOutlined />}
            onClick={abrirCrear}
          >
            Nuevo Empleado
          </Button>
        </Space>
      </div>

      {/* TABLA DE PERSONAL */}
      <Table
        {...tableProps}
        dataSource={datosFiltrados}
        rowKey="id"
        pagination={{ pageSize: 12, showSizeChanger: true }}
      >
        <Table.Column
          dataIndex="numero_empleado"
          title="No. Emp."
          width={100}
          render={(num) => num || "—"}
        />

        <Table.Column
          title="Nombre Completo"
          render={(_, record: UsuarioAdmin) => (
            <div>
              <strong>
                {record.first_name || record.last_name
                  ? `${record.first_name} ${record.last_name}`.trim()
                  : record.username}
              </strong>
              <div style={{ fontSize: 12, color: "#8c8c8c" }}>
                @{record.username}{" "}
                {record.telefono ? `• ${record.telefono}` : ""}
              </div>
            </div>
          )}
        />

        <Table.Column
          dataIndex="rol"
          title="Rol"
          width={160}
          render={(rol) => {
            const mapa: Record<string, { color: string; texto: string }> = {
              ADMINISTRADOR: { color: "purple", texto: "Administrador" },
              ALMACENISTA: { color: "blue", texto: "Almacenista" },
              TRABAJADOR: { color: "default", texto: "Trabajador" },
            };
            const info = mapa[rol] || { color: "default", texto: rol };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />

        <Table.Column
          title="Estatus / Adeudos"
          width={210}
          render={(_, record: UsuarioAdmin) => (
            <Space wrap>
              {record.is_active ? (
                <Tag color="success">Activo</Tag>
              ) : (
                <Tag color="default">Baja / Inactivo</Tag>
              )}

              {record.tiene_adeudos_pendientes && (
                <Tag color="error" icon={<WarningOutlined />}>
                  <strong>Con Adeudo</strong>
                </Tag>
              )}
            </Space>
          )}
        />

        <Table.Column
          title="Acciones"
          align="center"
          width={160}
          render={(_, record: UsuarioAdmin) => (
            <Space>
              <Button
                size="small"
                icon={<FileExcelOutlined />}
                title="Descargar hoja de resguardo en Excel"
                onClick={() => descargarResguardoExcel(record)}
              />
              <Button
                size="small"
                icon={<EditOutlined />}
                title="Editar empleado o contraseña"
                onClick={() => abrirEditar(record)}
              />
              {record.is_active && (
                <Button
                  size="small"
                  danger
                  icon={<UserDeleteOutlined />}
                  title="Procesar baja laboral"
                  onClick={() => abrirProtocoloBaja(record)}
                />
              )}
            </Space>
          )}
        />
      </Table>

      {/* =========================================================
          MODAL 1: ALTA / EDICIÓN DE EMPLEADO
          ========================================================= */}
      <Modal
        title={
          usuarioEditando
            ? `Editar Empleado: ${usuarioEditando.username}`
            : "Registrar Nuevo Empleado"
        }
        open={modalCrudOpen}
        onCancel={() => setModalCrudOpen(false)}
        onOk={() => formCrud.submit()}
        confirmLoading={creando || actualizando}
        okText="Guardar"
        cancelText="Cancelar"
        destroyOnClose
      >
        <Form form={formCrud} layout="vertical" onFinish={guardarUsuario}>
          <Space style={{ display: "flex" }} size="middle">
            <Form.Item
              name="username"
              label="Usuario de Acceso"
              rules={[
                { required: true, message: "Escribe un nombre de usuario" },
              ]}
              style={{ flex: 1 }}
            >
              <Input
                disabled={Boolean(usuarioEditando)}
                placeholder="Ej. jperez"
              />
            </Form.Item>

            <Form.Item
              name="numero_empleado"
              label="No. Empleado (Opcional)"
              style={{ flex: 1 }}
            >
              <Input placeholder="Ej. EMP-042" />
            </Form.Item>
          </Space>

          <Space style={{ display: "flex" }} size="middle">
            <Form.Item name="first_name" label="Nombre(s)" style={{ flex: 1 }}>
              <Input placeholder="Juan" />
            </Form.Item>

            <Form.Item name="last_name" label="Apellidos" style={{ flex: 1 }}>
              <Input placeholder="Pérez López" />
            </Form.Item>
          </Space>

          <Space style={{ display: "flex" }} size="middle">
            <Form.Item
              name="rol"
              label="Rol en el Sistema"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Select
                options={[
                  { value: "TRABAJADOR", label: "Trabajador (Campo)" },
                  { value: "ALMACENISTA", label: "Almacenista (Campo)" },
                  { value: "ADMINISTRADOR", label: "Administrador (Oficina)" },
                ]}
              />
            </Form.Item>

            <Form.Item name="telefono" label="Teléfono" style={{ flex: 1 }}>
              <Input placeholder="443 000 0000" />
            </Form.Item>
          </Space>

          <Form.Item name="email" label="Correo Electrónico (Opcional)">
            <Input type="email" placeholder="empleado@empresa.com" />
          </Form.Item>

          <Form.Item
            name="password"
            label={
              usuarioEditando
                ? "Nueva Contraseña (dejar vacío para no cambiar)"
                : "Contraseña Inicial"
            }
            rules={
              usuarioEditando
                ? []
                : [{ required: true, message: "Asigna una contraseña inicial" }]
            }
          >
            <Input.Password placeholder="••••••••" />
          </Form.Item>
        </Form>
      </Modal>

      {/* =========================================================
          MODAL 2: PROTOCOLO DE BAJA LABORAL
          ========================================================= */}
      <Modal
        title={`Protocolo de Baja: ${
          usuarioBaja?.first_name || usuarioBaja?.username || ""
        }`}
        open={modalBajaOpen}
        onCancel={() => setModalBajaOpen(false)}
        onOk={confirmarBaja}
        confirmLoading={procesandoBaja}
        okText="Confirmar Baja Definitiva"
        okButtonProps={{ danger: true }}
        cancelText="Cancelar"
        destroyOnClose
      >
        {cargandoResguardos ? (
          <Text type="secondary">Verificando equipo bajo resguardo...</Text>
        ) : resguardosBaja.length > 0 ? (
          <Space direction="vertical" style={{ width: "100%" }} size="middle">
            <Alert
              type="warning"
              showIcon
              message="¡Atención! Este trabajador aún tiene equipo sin devolver"
              description="Si confirmas la baja ahora, las herramientas listadas abajo se darán de baja por pérdida y se cargarán automáticamente como adeudo financiero al trabajador. Si las entregó físicamente, registra primero su Devolución en ventanilla."
            />

            <List
              size="small"
              bordered
              dataSource={resguardosBaja}
              renderItem={(item) => (
                <List.Item>
                  <span>
                    <strong>{item.cantidad}x</strong> {item.insumo_nombre}{" "}
                    {item.numero_serie ? `(SN: ${item.numero_serie})` : ""}
                  </span>
                  <Tag color="red">
                    ${Number(item.valor_unitario).toLocaleString("es-MX")}
                  </Tag>
                </List.Item>
              )}
            />
          </Space>
        ) : (
          <Alert
            type="success"
            showIcon
            message="Trabajador limpio de resguardos"
            description="No tiene herramientas pendientes por entregar. Su cuenta pasará a estado Inactivo conservando su historial de auditoría."
          />
        )}
      </Modal>
    </Card>
  );
}
