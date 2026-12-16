import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useInvalidate } from "@refinedev/core";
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
  Typography,
  Card,
  DatePicker,
  Switch,
  App,
} from "antd";
import {
  PlusSquareOutlined,
  FileExcelOutlined,
  SearchOutlined,
  WarningOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import api from "../api/axios";
import type { Insumo } from "./InsumosList";

const { Title, Text } = Typography;

export function StockConsumiblesList() {
  const { message } = App.useApp();
  const invalidate = useInvalidate();

  const { tableProps } = useTable<Insumo>({
    resource: "oficina/insumos",
    syncWithLocation: false,
  });

  const [busqueda, setBusqueda] = useState("");
  const [mostrarAgotados, setMostrarAgotados] = useState(false);
  const [pageSize, setPageSize] = useState(12);

  // Modal Entrada de Compra
  const [modalCompraOpen, setModalCompraOpen] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [descargandoExcel, setDescargandoExcel] = useState(false);
  const [formCompra] = Form.useForm();

  // Todos los consumibles del catálogo (para poder dar entrada incluso a los que tienen 0)
  const todosConsumibles = (tableProps.dataSource || []).filter(
    (i) => i.tipo_control === "CANTIDAD" && i.activo
  );

  // En la tabla, por defecto solo mostramos los que tienen disponibilidad > 0
  const consumiblesVisibles = todosConsumibles.filter((item) => {
    const tieneStock = mostrarAgotados ? true : item.stock_actual > 0;
    const coincideTexto = item.nombre.toLowerCase().includes(busqueda.toLowerCase());
    return tieneStock && coincideTexto;
  });

  const abrirModalCompra = (insumoPreseleccionado?: Insumo) => {
    formCompra.resetFields();
    if (insumoPreseleccionado) {
      formCompra.setFieldsValue({
        insumo_id: insumoPreseleccionado.id,
        cantidad_sumar: 1,
        precio_ultima_compra: Number(insumoPreseleccionado.precio_referencia),
      });
    } else {
      formCompra.setFieldsValue({ cantidad_sumar: 1 });
    }
    setModalCompraOpen(true);
  };

  const alElegirConsumible = (insumoId: number) => {
    const encontrado = todosConsumibles.find((c) => c.id === insumoId);
    if (encontrado) {
      formCompra.setFieldValue("precio_ultima_compra", Number(encontrado.precio_referencia));
    }
  };

  const guardarEntradaCompra = async (values: any) => {
    setGuardando(true);
    try {
      await api.post("/oficina/consumibles/entrada", {
        insumo_id: values.insumo_id,
        cantidad_sumar: values.cantidad_sumar,
        fecha_ultima_compra: values.fecha_ultima_compra
          ? values.fecha_ultima_compra.format("YYYY-MM-DD")
          : null,
        precio_ultima_compra: values.precio_ultima_compra,
      });
      message.success("Stock actualizado correctamente");
      setModalCompraOpen(false);
      invalidate({ resource: "oficina/insumos", invalidates: ["list"] });
    } catch (err: any) {
      message.error(err.response?.data?.detail || "Error al registrar compra");
    } finally {
      setGuardando(false);
    }
  };

  const exportarExcel = async () => {
    setDescargandoExcel(true);
    try {
      const response = await api.get("/oficina/reportes/excel?tipo=inventario", {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `Inventario_Global_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      message.error("No se pudo generar el archivo Excel");
    } finally {
      setDescargandoExcel(false);
    }
  };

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
          Stock Disponible de Insumos (No Seriados)
        </Title>

        <Space wrap>
          <Input
            placeholder="Buscar consumible..."
            prefix={<SearchOutlined />}
            allowClear
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ width: 220 }}
          />
          <Space>
            <Switch
              checked={mostrarAgotados}
              onChange={(checked) => setMostrarAgotados(checked)}
            />
            <Text type="secondary" style={{ fontSize: 13 }}>
              Incluir agotados (0)
            </Text>
          </Space>
          <Button
            icon={<FileExcelOutlined />}
            onClick={exportarExcel}
            loading={descargandoExcel}
          >
            Exportar Inventario
          </Button>
          <Button
            type="primary"
            icon={<PlusSquareOutlined />}
            onClick={() => abrirModalCompra()}
          >
            Registrar Compra / Entrada
          </Button>
        </Space>
      </div>

      <Table
        loading={tableProps.loading}
        dataSource={consumiblesVisibles}
        rowKey="id"
        pagination={{
          pageSize,
          showSizeChanger: true,
          pageSizeOptions: ["10", "12", "25", "50"],
          onShowSizeChange: (_, size) => setPageSize(size),
        }}
      >
        <Table.Column dataIndex="id" title="ID" width={70} />
        <Table.Column
          dataIndex="nombre"
          title="Consumible / EPP"
          render={(val, record: Insumo) => (
            <div>
              <strong>{val}</strong>
              {record.descripcion && (
                <div style={{ fontSize: 12, color: "#8c8c8c" }}>{record.descripcion}</div>
              )}
            </div>
          )}
        />
        <Table.Column
          dataIndex="categoria"
          title="Categoría"
          render={(cat) => <Tag color="cyan">{cat}</Tag>}
        />
        <Table.Column
          dataIndex="stock_actual"
          title="Disponible en Almacén"
          align="center"
          render={(stock: number, record: Insumo) => {
            const bajo = stock <= record.stock_minimo;
            return (
              <Tag
                color={bajo ? "error" : "success"}
                icon={bajo ? <WarningOutlined /> : <CheckCircleOutlined />}
                style={{ fontWeight: "bold", fontSize: 13 }}
              >
                {stock} Unidades
              </Tag>
            );
          }}
        />
        <Table.Column
          dataIndex="precio_referencia"
          title="Costo Unitario Ref."
          align="right"
          render={(val) =>
            `$${Number(val).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`
          }
        />
        <Table.Column
          title="Acciones"
          align="center"
          width={150}
          render={(_, record: Insumo) => (
            <Button
              size="small"
              type="primary"
              ghost
              icon={<PlusSquareOutlined />}
              onClick={() => abrirModalCompra(record)}
            >
              Sumar Entrada
            </Button>
          )}
        />
      </Table>

      <Modal
        title="Registrar Entrada / Compra de Consumible"
        open={modalCompraOpen}
        onCancel={() => setModalCompraOpen(false)}
        onOk={() => formCompra.submit()}
        confirmLoading={guardando}
        okText="Sumar al Almacén"
        cancelText="Cancelar"
        destroyOnClose
      >
        <Form form={formCompra} layout="vertical" onFinish={guardarEntradaCompra}>
          <Form.Item
            name="insumo_id"
            label="Consumible del Catálogo"
            rules={[{ required: true, message: "Selecciona un consumible" }]}
          >
            <Select
              showSearch
              placeholder="Selecciona el material..."
              optionFilterProp="label"
              onChange={alElegirConsumible}
              options={todosConsumibles.map((c) => ({
                value: c.id,
                label: `${c.nombre} (Actual: ${c.stock_actual})`,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="cantidad_sumar"
            label="Cantidad que ingresa al almacén"
            rules={[{ required: true, message: "Indica la cantidad" }]}
          >
            <InputNumber min={1} style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item name="precio_ultima_compra" label="Precio Unitario de Compra (MXN)">
            <InputNumber min={0} step={5} style={{ width: "100%" }} prefix="$" />
          </Form.Item>

          <Form.Item name="fecha_ultima_compra" label="Fecha de Compra">
            <DatePicker style={{ width: "100%" }} format="YYYY-MM-DD" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}