import { useCallback, useEffect, useState } from "react";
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
  Statistic,
  App,
} from "antd";
import {
  CheckCircleOutlined,
  SearchOutlined,
  DollarOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import api from "../api/axios";

const { Title, Text } = Typography;

export interface AdeudoOficina {
  id: number;
  insumo_nombre: string;
  numero_serie: string | null;
  costo_herramienta: string | number;
  estatus_pago: "PENDIENTE" | "PAGADO";
  fecha_incidente: string;
}

export function AdeudosList() {
  const { message } = App.useApp();

  const [adeudos, setAdeudos] = useState<AdeudoOficina[]>([]);
  const [cargando, setCargando] = useState(true);
  const [soloPendientes, setSoloPendientes] = useState<boolean>(true);
  const [busqueda, setBusqueda] = useState("");

  // Modal Saldar Adeudo
  const [modalSaldarOpen, setModalSaldarOpen] = useState(false);
  const [adeudoSeleccionado, setAdeudoSeleccionado] =
    useState<AdeudoOficina | null>(null);
  const [procesandoPago, setProcesandoPago] = useState(false);
  const [formSaldar] = Form.useForm();

  const [pageSize, setPageSize] = useState(10);

  const cargarAdeudos = useCallback(async () => {
    setCargando(true);
    try {
      const { data } = await api.get<AdeudoOficina[]>("/oficina/adeudos", {
        params: { solo_pendientes: soloPendientes },
      });
      setAdeudos(data);
    } catch {
      message.error("No se pudo cargar el listado de adeudos");
    } finally {
      setCargando(false);
    }
  }, [soloPendientes, message]);

  useEffect(() => {
    cargarAdeudos();
  }, [cargarAdeudos]);

  const abrirModalSaldar = (record: AdeudoOficina) => {
    setAdeudoSeleccionado(record);
    formSaldar.resetFields();
    formSaldar.setFieldsValue({
      observaciones:
        "Liquidado en caja / Descuento vía nómina / No pagado (condonado)",
    });
    setModalSaldarOpen(true);
  };

  const confirmarPago = async (values: { observaciones: string }) => {
    if (!adeudoSeleccionado) return;
    setProcesandoPago(true);
    try {
      await api.post(`/oficina/adeudos/${adeudoSeleccionado.id}/saldar`, {
        observaciones: values.observaciones || "Pagado en oficina",
      });
      message.success(
        "Adeudo saldado. La alerta roja del trabajador se ha limpiado.",
      );
      setModalSaldarOpen(false);
      await cargarAdeudos();
    } catch (err: any) {
      message.error(err.response?.data?.detail || "Error al registrar el pago");
    } finally {
      setProcesandoPago(false);
    }
  };

  // Filtrado por texto
  const datosFiltrados = adeudos.filter((a) => {
    const texto =
      `${a.insumo_nombre} ${a.numero_serie || ""} #${a.id}`.toLowerCase();
    return texto.includes(busqueda.toLowerCase());
  });

  // Cálculo del saldo total pendiente visible
  const totalPendiente = datosFiltrados
    .filter((a) => a.estatus_pago === "PENDIENTE")
    .reduce((acc, item) => acc + (Number(item.costo_herramienta) || 0), 0);

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      {/* TARJETA RESUMEN DE SALDO PENDIENTE */}
      <Card size="small">
        <Statistic
          title="Saldo Total Pendiente por Cobrar (Vista Actual)"
          value={totalPendiente}
          precision={2}
          prefix={<DollarOutlined />}
          suffix="MXN"
          valueStyle={{
            color: totalPendiente > 0 ? "#cf1322" : "#3f8600",
            fontWeight: "bold",
          }}
        />
      </Card>

      {/* TABLA PRINCIPAL DE ADEUDOS */}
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
            Control Financiero de Adeudos por Extravío
          </Title>

          <Space wrap>
            <Input
              placeholder="Buscar herramienta, serie o ID..."
              prefix={<SearchOutlined />}
              allowClear
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              style={{ width: 240 }}
            />
            <Select
              style={{ width: 190 }}
              value={soloPendientes}
              onChange={(val) => setSoloPendientes(val)}
              options={[
                { value: true, label: "Solo Pendientes de Pago" },
                { value: false, label: "Historial Completo" },
              ]}
            />
          </Space>
        </div>

        <Table
          dataSource={datosFiltrados}
          loading={cargando}
          rowKey="id"
          pagination={{
            pageSize,
            showSizeChanger: true,
            pageSizeOptions: ["10", "20", "50"],
            onShowSizeChange: (_, size) => setPageSize(size),
          }}
        >
          <Table.Column
            dataIndex="id"
            title="Folio"
            width={80}
            render={(id) => <strong>#{id}</strong>}
          />
          <Table.Column
            dataIndex="insumo_nombre"
            title="Herramienta / Insumo Extraviado"
            render={(nombre, record: AdeudoOficina) => (
              <div>
                <strong>{nombre}</strong>
                {record.numero_serie && (
                  <div style={{ fontSize: 12, color: "#8c8c8c" }}>
                    Serie: {record.numero_serie}
                  </div>
                )}
              </div>
            )}
          />
          <Table.Column dataIndex="trabajador_nombre" title="Trabajador" />
          <Table.Column
            dataIndex="fecha_incidente"
            title="Fecha del Incidente"
            align="center"
            width={180}
            render={(fecha) =>
              new Date(fecha).toLocaleDateString("es-MX", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })
            }
          />
          <Table.Column
            dataIndex="costo_herramienta"
            title="Monto a Cubrir"
            align="center"
            width={180}
            render={(val) => (
              <strong>
                $
                {Number(val).toLocaleString("es-MX", {
                  minimumFractionDigits: 2,
                })}{" "}
                MXN
              </strong>
            )}
          />
          <Table.Column
            dataIndex="estatus_pago"
            title="Estatus"
            align="center"
            width={200}
            render={(estatus) =>
              estatus === "PENDIENTE" ? (
                <Tag color="error" icon={<WarningOutlined />}>
                  Pendiente de Pago
                </Tag>
              ) : (
                <Tag color="success" icon={<CheckCircleOutlined />}>
                  Pagado / Saldado
                </Tag>
              )
            }
          />
          <Table.Column
            title="Acciones"
            align="center"
            width={200}
            render={(_, record: AdeudoOficina) =>
              record.estatus_pago === "PENDIENTE" ? (
                <Button
                  size="small"
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  onClick={() => abrirModalSaldar(record)}
                >
                  Marcar Pagado
                </Button>
              ) : (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Liquidado
                </Text>
              )
            }
          />
        </Table>

        {/* MODAL PARA SALDAR ADEUDO */}
        <Modal
          title={`Liquidar Adeudo #${adeudoSeleccionado?.id || ""}`}
          open={modalSaldarOpen}
          onCancel={() => setModalSaldarOpen(false)}
          onOk={() => formSaldar.submit()}
          confirmLoading={procesandoPago}
          okText="Confirmar Pago y Limpiar Alerta"
          cancelText="Cancelar"
          destroyOnClose
        >
          <div style={{ marginBottom: 16 }}>
            <Text>
              Herramienta: <strong>{adeudoSeleccionado?.insumo_nombre}</strong>
            </Text>
            <br />
            <Text>
              Monto a saldar:{" "}
              <strong style={{ color: "#cf1322" }}>
                $
                {Number(
                  adeudoSeleccionado?.costo_herramienta || 0,
                ).toLocaleString("es-MX", { minimumFractionDigits: 2 })}{" "}
                MXN
              </strong>
            </Text>
          </div>

          <Form form={formSaldar} layout="vertical" onFinish={confirmarPago}>
            <Form.Item
              name="observaciones"
              label="Comprobante / Forma de Liquidación"
              rules={[
                { required: true, message: "Escribe una referencia de pago" },
              ]}
            >
              <Input.TextArea
                rows={3}
                placeholder="Ej. Descuento aplicado en nómina quincena 12 / Recibo de caja #405..."
              />
            </Form.Item>
          </Form>
        </Modal>
      </Card>
    </Space>
  );
}
