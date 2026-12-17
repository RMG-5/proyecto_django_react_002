import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useList, useInvalidate } from "@refinedev/core";
import {
  Table,
  Button,
  Space,
  Tag,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Popconfirm,
  Typography,
  Card,
  Divider,
  App,
} from "antd";
import {
  PlusOutlined,
  CheckOutlined,
  CloseOutlined,
  StopOutlined,
  EyeOutlined,
  MinusCircleOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import api from "../api/axios";
import type { Insumo } from "./InsumosList";
import type { Kit } from "./KitsList";

const { Title, Text } = Typography;

interface DetalleOrden {
  id: number;
  insumo_id: number;
  insumo_nombre: string;
  tipo_control: string;
  item_unico_id: number | null;
  numero_serie: string | null;
  cantidad: number;
}

export interface OrdenOficina {
  id: number;
  folio: string;
  creado_por_id: number | null;
  creado_por_nombre: string | null;
  tipo_movimiento: "ENTREGA" | "DEVOLUCION" | "TRASPASO" | "REEMPLAZO_ROTURA";
  estatus: "PENDIENTE" | "APROBADA" | "COMPLETADA" | "RECHAZADA" | "CANCELADA";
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

interface UsuarioOpcion {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  rol: string;
  is_active: boolean;
}

export function OrdenesList() {
  const { message } = App.useApp();
  const invalidate = useInvalidate();

  const { tableProps } = useTable<OrdenOficina>({
    resource: "oficina/ordenes",
    syncWithLocation: false,
  });

  const { query: usuariosQuery } = useList<UsuarioOpcion>({
    resource: "oficina/usuarios",
    pagination: { mode: "off" },
  });
  const trabajadoresActivos = (usuariosQuery.data?.data || []).filter(
    (u) => u.is_active && u.rol === "TRABAJADOR",
  );

  const { query: kitsQuery } = useList<Kit>({
    resource: "oficina/kits",
    pagination: { mode: "off" },
  });
  const listaKits = kitsQuery.data?.data || [];

  const { query: insumosQuery } = useList<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
  });
  const listaInsumos = insumosQuery.data?.data || [];

  // Filtros y Paginación
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstatus, setFiltroEstatus] = useState<string | null>(null);
  const [filtroTipo, setFiltroTipo] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(12);

  // Modales independientes
  const [modalCrearOpen, setModalCrearOpen] = useState(false);
  const [guardandoOrden, setGuardandoOrden] = useState(false);
  const [formCrear] = Form.useForm();

  const [modalRechazoOpen, setModalRechazoOpen] = useState(false);
  const [ordenRechazar, setOrdenRechazar] = useState<OrdenOficina | null>(null);
  const [procesandoAccion, setProcesandoAccion] = useState(false);
  const [formRechazo] = Form.useForm();

  const [fotoModalUrl, setFotoModalUrl] = useState<string | null>(null);

  const refrescar = () => {
    invalidate({ resource: "oficina/ordenes", invalidates: ["list"] });
  };

  const aprobarOrden = async (ordenId: number) => {
    setProcesandoAccion(true);
    try {
      await api.post(`/oficina/ordenes/${ordenId}/aprobar`);
      message.success(
        `Orden #${ordenId} aprobada y enviada a ventanilla de almacén`,
      );
      refrescar();
    } catch (err: any) {
      message.error(
        err.response?.data?.detail || "No se pudo aprobar la orden",
      );
    } finally {
      setProcesandoAccion(false);
    }
  };

  const cancelarOrden = async (ordenId: number) => {
    setProcesandoAccion(true);
    try {
      await api.post(`/ordenes/${ordenId}/cancelar`, {
        motivo_cancelacion: "Cancelada desde oficina",
      });
      message.info(`Orden #${ordenId} cancelada`);
      refrescar();
    } catch (err: any) {
      message.error(
        err.response?.data?.detail || "No se pudo cancelar la orden",
      );
    } finally {
      setProcesandoAccion(false);
    }
  };

  const abrirRechazo = (orden: OrdenOficina) => {
    setOrdenRechazar(orden);
    formRechazo.resetFields();
    setModalRechazoOpen(true);
  };

  const confirmarRechazo = async (values: { motivo_rechazo: string }) => {
    if (!ordenRechazar) return;
    setProcesandoAccion(true);
    try {
      await api.post(`/oficina/ordenes/${ordenRechazar.id}/rechazar`, {
        motivo_rechazo: values.motivo_rechazo,
      });
      message.info(`Orden #${ordenRechazar.id} rechazada`);
      setModalRechazoOpen(false);
      refrescar();
    } catch (err: any) {
      message.error(err.response?.data?.detail || "Error al rechazar la orden");
    } finally {
      setProcesandoAccion(false);
    }
  };

  const abrirCrearOrden = () => {
    formCrear.resetFields();
    formCrear.setFieldsValue({
      tipo_movimiento: "ENTREGA",
      kits_ids: [],
      items_solicitados: [],
    });
    setModalCrearOpen(true);
  };

  const guardarNuevaOrden = async (values: any) => {
    const kitsSeleccionados = values.kits_ids || [];
    const itemsLimpios = (values.items_solicitados || []).filter(
      (i: any) => i && i.insumo_id && i.cantidad > 0,
    );

    if (kitsSeleccionados.length === 0 && itemsLimpios.length === 0) {
      message.warning("Selecciona al menos un Kit o un insumo individual.");
      return;
    }

    setGuardandoOrden(true);
    try {
      await api.post("/ordenes", {
        tipo_movimiento: values.tipo_movimiento,
        trabajador_origen_id:
          values.tipo_movimiento === "DEVOLUCION" ? values.trabajador_id : null,
        trabajador_destino_id:
          values.tipo_movimiento !== "DEVOLUCION" ? values.trabajador_id : null,
        kits_ids: kitsSeleccionados,
        items_solicitados: itemsLimpios,
        motivo: values.motivo || "Asignación generada desde oficina",
        auto_aprobar: true,
      });

      message.success("Orden creada y enviada al almacenista");
      setModalCrearOpen(false);
      refrescar();
    } catch (err: any) {
      message.error(err.response?.data?.detail || "Error al generar la orden");
    } finally {
      setGuardandoOrden(false);
    }
  };

  const datosFiltrados = (tableProps.dataSource || []).filter((o) => {
    const texto = `#${o.id} ${o.trabajador_origen_nombre || ""} ${
      o.trabajador_destino_nombre || ""
    }`.toLowerCase();
    const coincideTexto = texto.includes(busqueda.toLowerCase());
    const coincideEstatus = !filtroEstatus || o.estatus === filtroEstatus;
    const coincideTipo = !filtroTipo || o.tipo_movimiento === filtroTipo;
    return coincideTexto && coincideEstatus && coincideTipo;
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
          Órdenes de Movimiento y Solicitudes
        </Title>

        <Space wrap>
          <Input
            placeholder="Buscar orden o trabajador..."
            prefix={<SearchOutlined />}
            allowClear
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ width: 210 }}
          />
          <Select
            allowClear
            placeholder="Tipo movimiento"
            style={{ width: 165 }}
            value={filtroTipo}
            onChange={(val) => setFiltroTipo(val || null)}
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
            onChange={(val) => setFiltroEstatus(val || null)}
            options={[
              { value: "PENDIENTE", label: "Pendiente de Aprobación" },
              { value: "APROBADA", label: "Aprobada (En Almacén)" },
              { value: "COMPLETADA", label: "Completada y Firmada" },
              { value: "RECHAZADA", label: "Rechazada" },
              { value: "CANCELADA", label: "Cancelada" },
            ]}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={abrirCrearOrden}
          >
            Nueva Asignación / Kit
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
          pageSizeOptions: ["10", "12", "25", "50"],
          onShowSizeChange: (_, size) => setPageSize(size),
        }}
      >
        <Table.Column
          dataIndex="id"
          title="Orden"
          width={80}
          render={(id) => <strong>#{id}</strong>}
        />
        <Table.Column
          dataIndex="tipo_movimiento"
          title="Tipo"
          width={150}
          render={(tipo) => {
            const mapa: Record<string, { color: string; texto: string }> = {
              ENTREGA: { color: "blue", texto: "Entrega" },
              DEVOLUCION: { color: "cyan", texto: "Devolución" },
              TRASPASO: { color: "purple", texto: "Traspaso" },
              REEMPLAZO_ROTURA: { color: "volcano", texto: "Reemplazo Rotura" },
            };
            const info = mapa[tipo] || { color: "default", texto: tipo };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />
        <Table.Column
          title="Trabajador(es)"
          render={(_, record: OrdenOficina) => (
            <div style={{ fontSize: 13 }}>
              {record.trabajador_origen_nombre && (
                <div>
                  <Text type="secondary">Entrega:</Text>{" "}
                  <strong>{record.trabajador_origen_nombre}</strong>
                </div>
              )}
              {record.trabajador_destino_nombre && (
                <div>
                  <Text type="secondary">Recibe:</Text>{" "}
                  <strong>{record.trabajador_destino_nombre}</strong>
                </div>
              )}
            </div>
          )}
        />
        <Table.Column
          dataIndex="detalles"
          title="Insumos"
          render={(detalles: DetalleOrden[]) => (
            <Space wrap size={[4, 4]}>
              {detalles?.map((d) => (
                <Tag key={d.id}>
                  {d.cantidad}x {d.insumo_nombre}
                  {d.numero_serie ? ` (${d.numero_serie})` : ""}
                </Tag>
              ))}
            </Space>
          )}
        />
        <Table.Column
          dataIndex="motivo"
          title="Motivo / Evidencia"
          render={(motivo, record: OrdenOficina) => (
            <Space direction="vertical" size={4}>
              <Text style={{ fontSize: 12 }}>{motivo || "—"}</Text>
              {record.foto_evidencia && (
                <Button
                  size="small"
                  type="link"
                  icon={<EyeOutlined />}
                  style={{ padding: 0 }}
                  onClick={() => setFotoModalUrl(record.foto_evidencia)}
                >
                  Ver Foto Evidencia
                </Button>
              )}
            </Space>
          )}
        />
        <Table.Column
          dataIndex="estatus"
          title="Estatus"
          width={140}
          render={(est) => {
            const mapa: Record<string, { color: string; texto: string }> = {
              PENDIENTE: { color: "warning", texto: "Pendiente" },
              APROBADA: { color: "processing", texto: "En Almacén" },
              COMPLETADA: { color: "success", texto: "Completada" },
              RECHAZADA: { color: "error", texto: "Rechazada" },
              CANCELADA: { color: "default", texto: "Cancelada" },
            };
            const info = mapa[est] || { color: "default", texto: est };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />
        <Table.Column
          title="Acciones"
          align="center"
          width={180}
          render={(_, record: OrdenOficina) => {
            if (record.estatus === "PENDIENTE") {
              return (
                <Space>
                  <Button
                    size="small"
                    type="primary"
                    icon={<CheckOutlined />}
                    loading={procesandoAccion}
                    onClick={() => aprobarOrden(record.id)}
                  >
                    Aprobar
                  </Button>
                  <Button
                    size="small"
                    danger
                    icon={<CloseOutlined />}
                    title="Rechazar solicitud"
                    onClick={() => abrirRechazo(record)}
                  />
                </Space>
              );
            }
            if (record.estatus === "APROBADA") {
              return (
                <Popconfirm
                  title="¿Cancelar esta orden?"
                  description="Se retirará de la ventanilla del almacenista."
                  okText="Sí, cancelar"
                  cancelText="No"
                  onConfirm={() => cancelarOrden(record.id)}
                >
                  <Button size="small" danger icon={<StopOutlined />}>
                    Cancelar
                  </Button>
                </Popconfirm>
              );
            }
            return (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {new Date(record.fecha_creacion).toLocaleDateString("es-MX")}
              </Text>
            );
          }}
        />
      </Table>

      {/* MODAL 1: CREAR NUEVA ORDEN */}
      <Modal
        title="Nueva Orden de Movimiento (Despacho Inmediato)"
        open={modalCrearOpen}
        onCancel={() => setModalCrearOpen(false)}
        onOk={() => formCrear.submit()}
        confirmLoading={guardandoOrden}
        okText="Generar y Enviar a Almacén"
        cancelText="Cancelar"
        width={620}
        destroyOnClose
      >
        <Form form={formCrear} layout="vertical" onFinish={guardarNuevaOrden}>
          <Space style={{ display: "flex" }} size="middle">
            <Form.Item
              name="tipo_movimiento"
              label="Tipo de Movimiento"
              rules={[{ required: true }]}
              style={{ width: 200 }}
            >
              <Select
                options={[
                  { value: "ENTREGA", label: "Entrega a Trabajador" },
                  { value: "DEVOLUCION", label: "Devolución a Almacén" },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="trabajador_id"
              label="Trabajador"
              rules={[{ required: true, message: "Selecciona un trabajador" }]}
              style={{ flex: 1 }}
            >
              <Select
                showSearch
                placeholder="Buscar empleado..."
                optionFilterProp="label"
                options={trabajadoresActivos.map((t) => ({
                  value: t.id,
                  label:
                    t.first_name || t.last_name
                      ? `${t.first_name} ${t.last_name} (${t.username})`
                      : t.username,
                }))}
              />
            </Form.Item>
          </Space>

          <Form.Item
            name="kits_ids"
            label="Asignar Kits Predefinidos (Opcional)"
          >
            <Select
              mode="multiple"
              allowClear
              placeholder="Selecciona uno o más Kits..."
              optionFilterProp="label"
              options={listaKits.map((k) => ({
                value: k.id,
                label: `${k.nombre} (${k.items.length} artículos)`,
              }))}
            />
          </Form.Item>

          <Divider orientation="left" plain>
            <Text type="secondary">
              Insumos Individuales Adicionales (Opcional)
            </Text>
          </Divider>

          <Form.List name="items_solicitados">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }) => (
                  <Space
                    key={key}
                    style={{ display: "flex", marginBottom: 8 }}
                    align="baseline"
                  >
                    <Form.Item
                      {...restField}
                      name={[name, "insumo_id"]}
                      rules={[{ required: true, message: "Elige insumo" }]}
                      style={{ width: 390, marginBottom: 0 }}
                    >
                      <Select
                        showSearch
                        placeholder="Selecciona herramienta o consumible..."
                        optionFilterProp="label"
                        options={listaInsumos.map((ins) => ({
                          value: ins.id,
                          label: `${ins.nombre} (Disp: ${ins.stock_actual})`,
                        }))}
                      />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, "cantidad"]}
                      initialValue={1}
                      rules={[{ required: true }]}
                      style={{ width: 100, marginBottom: 0 }}
                    >
                      <InputNumber
                        min={1}
                        max={100}
                        style={{ width: "100%" }}
                      />
                    </Form.Item>

                    <MinusCircleOutlined
                      onClick={() => remove(name)}
                      style={{
                        color: "#ff4d4f",
                        fontSize: 18,
                        cursor: "pointer",
                      }}
                    />
                  </Space>
                ))}

                <Button
                  type="dashed"
                  onClick={() => add({ insumo_id: undefined, cantidad: 1 })}
                  block
                  icon={<PlusOutlined />}
                >
                  Agregar insumo suelto
                </Button>
              </>
            )}
          </Form.List>

          <Form.Item
            name="motivo"
            label="Observaciones / Motivo"
            style={{ marginTop: 16 }}
          >
            <Input.TextArea rows={2} placeholder="Escribe observaciones..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL 2: RECHAZAR SOLICITUD DEL TRABAJADOR */}
      <Modal
        title={`Rechazar Solicitud #${ordenRechazar?.id || ""}`}
        open={modalRechazoOpen}
        onCancel={() => setModalRechazoOpen(false)}
        onOk={() => formRechazo.submit()}
        confirmLoading={procesandoAccion}
        okText="Confirmar Rechazo"
        okButtonProps={{ danger: true }}
        cancelText="Cancelar"
        destroyOnClose
      >
        <Form form={formRechazo} layout="vertical" onFinish={confirmarRechazo}>
          <Form.Item
            name="motivo_rechazo"
            label="Motivo del rechazo (Visible para el trabajador)"
            rules={[
              { required: true, message: "Indica el motivo del rechazo" },
            ]}
          >
            <Input.TextArea
              rows={3}
              placeholder="Ej. El trabajador ya cuenta con este equipo asignado..."
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL 3: VISOR DE EVIDENCIA FOTOGRÁFICA */}
      <Modal
        title="Evidencia Adjunta por Trabajador"
        open={Boolean(fotoModalUrl)}
        onCancel={() => setFotoModalUrl(null)}
        footer={null}
        centered
      >
        {fotoModalUrl && (
          <div style={{ textAlign: "center" }}>
            <img
              src={fotoModalUrl}
              alt="Evidencia adjunta"
              style={{ maxWidth: "100%", maxHeight: "70vh" }}
            />
          </div>
        )}
      </Modal>
    </Card>
  );
}
