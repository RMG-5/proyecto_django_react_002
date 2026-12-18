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
  Popconfirm,
  App,
} from "antd";
import {
  UserAddOutlined,
  EditOutlined,
  UserDeleteOutlined,
  SearchOutlined,
  WarningOutlined,
  FileExcelOutlined,
  UndoOutlined,
  ToolOutlined,
  ExclamationCircleOutlined,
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

// Formatea automáticamente a XXX-XXX-XXXX (10 dígitos)
function formatearTelefono(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 10);
  if (digitos.length <= 3) return digitos;
  if (digitos.length <= 6) return `${digitos.slice(0, 3)}-${digitos.slice(3)}`;
  return `${digitos.slice(0, 3)}-${digitos.slice(3, 6)}-${digitos.slice(6)}`;
}

export function UsuariosList() {
  const { message } = App.useApp();
  const invalidate = useInvalidate();

  const { tableProps } = useTable<UsuarioAdmin>({
    resource: "oficina/usuarios",
    syncWithLocation: false,
  });

  const { mutate: crearUsuario, isPending: creando } = useCreate();
  const { mutate: actualizarUsuario, isPending: actualizando } = useUpdate();

  const [busqueda, setBusqueda] = useState("");
  const [filtroRol, setFiltroRol] = useState<string | null>(null);
  const [soloActivos, setSoloActivos] = useState<boolean>(true);
  const [pageSize, setPageSize] = useState(10);

  // Modal Alta / Edición
  const [modalCrudOpen, setModalCrudOpen] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState<UsuarioAdmin | null>(
    null,
  );
  const [formCrud] = Form.useForm();

  // Modal Auditoría de Resguardo (Generar Adeudo / Rotura desde Oficina)
  const [modalResguardoOpen, setModalResguardoOpen] = useState(false);
  const [usuarioAuditar, setUsuarioAuditar] = useState<UsuarioAdmin | null>(
    null,
  );
  const [resguardosAuditar, setResguardosAuditar] = useState<
    ResguardoEmpleado[]
  >([]);
  const [cargandoAuditoria, setCargandoAuditoria] = useState(false);

  // Modal Protocolo de Baja Laboral
  const [modalBajaOpen, setModalBajaOpen] = useState(false);
  const [usuarioBaja, setUsuarioBaja] = useState<UsuarioAdmin | null>(null);
  const [resguardosBaja, setResguardosBaja] = useState<ResguardoEmpleado[]>([]);
  const [cargandoResguardos, setCargandoResguardos] = useState(false);
  const [procesandoBaja, setProcesandoBaja] = useState(false);

  const abrirCrear = () => {
    setUsuarioEditando(null);
    formCrud.resetFields();
    setTimeout(() => {
      formCrud.setFieldsValue({
        username: "",
        password: "",
        first_name: "",
        last_name: "",
        email: "",
        telefono: "",
        numero_empleado: "",
        rol: "TRABAJADOR",
      });
    }, 0);
    setModalCrudOpen(true);
  };

  const abrirEditar = (record: UsuarioAdmin) => {
    setUsuarioEditando(record);
    formCrud.setFieldsValue({
      username: record.username,
      first_name: record.first_name,
      last_name: record.last_name,
      email: record.email,
      rol: record.rol,
      telefono: record.telefono ? formatearTelefono(record.telefono) : "",
      numero_empleado: record.numero_empleado,
      password: "",
    });
    setModalCrudOpen(true);
  };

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

  const reactivarUsuario = async (id: number) => {
    try {
      await api.post(`/oficina/usuarios/${id}/reactivar`);
      message.success("Empleado reactivado correctamente");
      invalidate({ resource: "oficina/usuarios", invalidates: ["list"] });
    } catch {
      message.error("No se pudo reactivar al usuario");
    }
  };

  // Auditoría de resguardo desde oficina (para detectar faltantes en inventario)
  const abrirAuditoriaResguardo = async (record: UsuarioAdmin) => {
    setUsuarioAuditar(record);
    setResguardosAuditar([]);
    setModalResguardoOpen(true);
    setCargandoAuditoria(true);
    try {
      const { data } = await api.get<ResguardoEmpleado[]>(
        `/trabajadores/${record.id}/resguardo`,
      );
      setResguardosAuditar(data);
    } catch {
      message.error("No se pudo consultar el resguardo del empleado");
    } finally {
      setCargandoAuditoria(false);
    }
  };

  const reportarPerdidaOficina = async (resguardoId: number) => {
    if (!usuarioAuditar) return;
    try {
      await api.post("/adeudos/reportar-perdida", {
        resguardo_id: resguardoId,
        observaciones: "Faltante detectado en auditoría física desde oficina",
      });
      message.warning(
        "Extravío registrado. Se generó el adeudo y se activó la alerta.",
      );
      await abrirAuditoriaResguardo(usuarioAuditar);
      invalidate({ resource: "oficina/usuarios", invalidates: ["list"] });
    } catch (err: any) {
      message.error(
        err.response?.data?.detail || "Error al registrar extravío",
      );
    }
  };

  const reportarRoturaOficina = async (item: ResguardoEmpleado) => {
    if (!usuarioAuditar) return;
    try {
      await api.post("/bajas/reportar-rotura", {
        resguardo_id: item.id,
        cantidad: item.cantidad,
        motivo: "Baja por deterioro/rotura registrada en revisión de oficina",
      });
      message.success(
        "Herramienta dada de baja por deterioro y liberada del resguardo.",
      );
      await abrirAuditoriaResguardo(usuarioAuditar);
    } catch (err: any) {
      message.error(
        err.response?.data?.detail || "Error al registrar baja por rotura",
      );
    }
  };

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

  const confirmarBaja = async () => {
    if (!usuarioBaja) return;
    setProcesandoBaja(true);
    try {
      const { data: adeudosGenerados } = await api.post(
        `/oficina/usuarios/${usuarioBaja.id}/baja`,
      );
      if (adeudosGenerados.length > 0) {
        message.warning(
          `Baja procesada. Se generaron ${adeudosGenerados.length} adeudo(s) y se cancelaron órdenes pendientes.`,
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
            style={{ width: 165 }}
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

      <Table
        loading={tableProps.loading}
        dataSource={datosFiltrados}
        rowKey="id"
        pagination={{
          pageSize,
          showSizeChanger: true,
          pageSizeOptions: ["10", "15", "25", "50"],
          onShowSizeChange: (_, size) => setPageSize(size),
        }}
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
          width={150}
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
          width={210}
          render={(_, record: UsuarioAdmin) => (
            <Space>
              <Button
                size="small"
                icon={<ToolOutlined />}
                title="Auditar resguardo / Reportar pérdida o rotura"
                onClick={() => abrirAuditoriaResguardo(record)}
              />
              <Button
                size="small"
                color="green"
                variant="outlined"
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
              {record.is_active ? (
                <Button
                  size="small"
                  danger
                  icon={<UserDeleteOutlined />}
                  title="Procesar baja laboral"
                  onClick={() => abrirProtocoloBaja(record)}
                />
              ) : (
                <Popconfirm
                  title="¿Reactivar a este empleado?"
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
      </Table>

      {/* MODAL 1: ALTA / EDICIÓN DE EMPLEADO */}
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
        <Form
          form={formCrud}
          layout="vertical"
          onFinish={guardarUsuario}
          autoComplete="off"
        >
          <Space style={{ display: "flex" }} size="middle">
            <Form.Item
              name="username"
              label="Usuario de Acceso"
              rules={[
                { required: true, message: "Escribe un nombre de usuario" },
                {
                  pattern: /^[\w.@+-]+$/,
                  message: "Solo letras, números y @/./+/-/_ (sin espacios)",
                },
              ]}
              style={{ flex: 1 }}
            >
              <Input
                disabled={Boolean(usuarioEditando)}
                autoComplete="off"
                placeholder="Ej. kevin_garcia"
              />
            </Form.Item>

            <Form.Item
              name="numero_empleado"
              label="No. Empleado"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="Ej. EMP-042" />
            </Form.Item>
          </Space>

          <Space style={{ display: "flex" }} size="middle">
            <Form.Item name="first_name" label="Nombre(s)" style={{ flex: 1 }}>
              <Input placeholder="Kevin" />
            </Form.Item>

            <Form.Item name="last_name" label="Apellidos" style={{ flex: 1 }}>
              <Input placeholder="García Robles" />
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

            <Form.Item
              name="telefono"
              label="Teléfono (10 dígitos)"
              rules={[
                {
                  pattern: /^(\d{3}-\d{3}-\d{4})?$/,
                  message: "Formato requerido: 443-123-4567",
                },
              ]}
              style={{ flex: 1 }}
            >
              <Input
                placeholder="443-170-6207"
                maxLength={12}
                onChange={(e) =>
                  formCrud.setFieldValue(
                    "telefono",
                    formatearTelefono(e.target.value),
                  )
                }
              />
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
                : "Contraseña Inicial (mín. 8 caracteres, no común)"
            }
            rules={
              usuarioEditando
                ? [{ min: 8, message: "Debe tener al menos 8 caracteres" }]
                : [
                    {
                      required: true,
                      message: "Asigna una contraseña inicial",
                    },
                    { min: 8, message: "Debe tener al menos 8 caracteres" },
                  ]
            }
          >
            <Input.Password
              autoComplete="new-password"
              placeholder="••••••••"
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL 2: AUDITORÍA DE RESGUARDO (GENERAR ADEUDO POR EXTRAVÍO / ROTURA) */}
      <Modal
        title={`Equipo Bajo Resguardo: ${
          usuarioAuditar?.first_name || usuarioAuditar?.username || ""
        }`}
        open={modalResguardoOpen}
        onCancel={() => setModalResguardoOpen(false)}
        footer={[
          <Button key="cerrar" onClick={() => setModalResguardoOpen(false)}>
            Cerrar
          </Button>,
        ]}
        width={650}
      >
        {cargandoAuditoria ? (
          <Text type="secondary">Consultando inventario asignado...</Text>
        ) : resguardosAuditar.length === 0 ? (
          <Alert
            type="info"
            showIcon
            message="Sin equipo asignado"
            description="Este empleado no tiene herramientas o materiales bajo su resguardo actualmente."
          />
        ) : (
          <List
            bordered
            dataSource={resguardosAuditar}
            renderItem={(item) => (
              <List.Item
                actions={[
                  <Popconfirm
                    key="rotura"
                    title="¿Dar de baja por rotura?"
                    description="Se libera el resguardo sin generar cobro al trabajador."
                    okText="Sí, baja rotura"
                    cancelText="Cancelar"
                    onConfirm={() => reportarRoturaOficina(item)}
                  >
                    <Button size="small">Baja Rotura</Button>
                  </Popconfirm>,
                  <Popconfirm
                    key="perdida"
                    title="¿Reportar extravío y cargar adeudo?"
                    description={`Se generará un adeudo por $${Number(
                      item.valor_unitario,
                    ).toLocaleString("es-MX")} MXN y se activará alerta roja.`}
                    okText="Sí, generar adeudo"
                    okButtonProps={{ danger: true }}
                    cancelText="Cancelar"
                    onConfirm={() => reportarPerdidaOficina(item.id)}
                  >
                    <Button
                      size="small"
                      danger
                      icon={<ExclamationCircleOutlined />}
                    >
                      Extravío (Adeudo)
                    </Button>
                  </Popconfirm>,
                ]}
              >
                <List.Item.Meta
                  title={
                    <span>
                      <strong>{item.cantidad}x</strong> {item.insumo_nombre}{" "}
                      {item.numero_serie && (
                        <Tag color="blue">SN: {item.numero_serie}</Tag>
                      )}
                    </span>
                  }
                  description={`Valor unitario: $${Number(
                    item.valor_unitario,
                  ).toLocaleString("es-MX")} MXN`}
                />
              </List.Item>
            )}
          />
        )}
      </Modal>

      {/* MODAL 3: PROTOCOLO DE BAJA LABORAL */}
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
              description="Si confirmas la baja ahora, las herramientas listadas abajo se darán de baja por pérdida y se cargarán automáticamente como adeudo financiero al trabajador."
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
            description="No tiene herramientas pendientes por entregar. Su cuenta pasará a estado Inactivo conservando su historial."
          />
        )}
      </Modal>
    </Card>
  );
}
