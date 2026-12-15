import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useCreate, useUpdate, useDelete, useInvalidate } from "@refinedev/core";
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
  DatePicker,
  App,
} from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  FileExcelOutlined,
  PlusSquareOutlined,
  SearchOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import api from "../api/axios";

const { Title } = Typography;

export interface Insumo {
  id: number;
  nombre: string;
  descripcion: string;
  categoria: "EQUIPO DE SEGURIDAD" | "HERRAMIENTA MENOR" | "CONSUMIBLE";
  tipo_control: "SERIE" | "CANTIDAD";
  precio_referencia: string | number;
  stock_minimo: number;
  activo: boolean;
  stock_actual: number;
}

export function InsumosList() {
  const { message } = App.useApp();
  const invalidate = useInvalidate();

  // Tabla conectada a GET /api/oficina/insumos
  const { tableProps } = useTable<Insumo>({
    resource: "oficina/insumos",
    syncWithLocation: false,
  });

  // Mutaciones de Refine
  const { mutate: crearInsumo, isPending: creando } = useCreate();
  const { mutate: actualizarInsumo, isPending: actualizando } = useUpdate();
  const { mutate: desactivarInsumo } = useDelete();

  // Filtro local rápido por texto
  const [busqueda, setBusqueda] = useState("");

  // Estados Modal CRUD (Crear / Editar Insumo)
  const [modalCrudOpen, setModalCrudOpen] = useState(false);
  const [insumoEditando, setInsumoEditando] = useState<Insumo | null>(null);
  const [formCrud] = Form.useForm();

  // Estados Modal Entrada de Consumible
  const [modalStockOpen, setModalStockOpen] = useState(false);
  const [insumoStock, setInsumoStock] = useState<Insumo | null>(null);
  const [guardandoStock, setGuardandoStock] = useState(false);
  const [formStock] = Form.useForm();

  // Estado descarga Excel
  const [descargandoExcel, setDescargandoExcel] = useState(false);

  // Abrir modal para crear
  const abrirCrear = () => {
    setInsumoEditando(null);
    formCrud.resetFields();
    formCrud.setFieldsValue({
      categoria: "CONSUMIBLE",
      tipo_control: "CANTIDAD",
      precio_referencia: 0,
      stock_minimo: 5,
      activo: true,
    });
    setModalCrudOpen(true);
  };

  // Abrir modal para editar
  const abrirEditar = (record: Insumo) => {
    setInsumoEditando(record);
    formCrud.setFieldsValue({
      nombre: record.nombre,
      descripcion: record.descripcion,
      categoria: record.categoria,
      tipo_control: record.tipo_control,
      precio_referencia: Number(record.precio_referencia),
      stock_minimo: record.stock_minimo,
      activo: record.activo,
    });
    setModalCrudOpen(true);
  };

  // Guardar Alta o Edición
  const guardarInsumo = (values: any) => {
    if (insumoEditando) {
      actualizarInsumo(
        {
          resource: "oficina/insumos",
          id: insumoEditando.id,
          values,
        },
        {
          onSuccess: () => {
            message.success("Insumo actualizado correctamente");
            setModalCrudOpen(false);
          },
        }
      );
    } else {
      crearInsumo(
        {
          resource: "oficina/insumos",
          values,
        },
        {
          onSuccess: () => {
            message.success("Insumo registrado en el catálogo");
            setModalCrudOpen(false);
          },
        }
      );
    }
  };

  // Abrir modal de entrada rápida de consumibles
  const abrirEntradaStock = (record: Insumo) => {
    setInsumoStock(record);
    formStock.resetFields();
    formStock.setFieldsValue({
      cantidad_sumar: 1,
      precio_ultima_compra: Number(record.precio_referencia),
    });
    setModalStockOpen(true);
  };

  const guardarEntradaStock = async (values: any) => {
    if (!insumoStock) return;
    setGuardandoStock(true);
    try {
      await api.post("/oficina/consumibles/entrada", {
        insumo_id: insumoStock.id,
        cantidad_sumar: values.cantidad_sumar,
        fecha_ultima_compra: values.fecha_ultima_compra
          ? values.fecha_ultima_compra.format("YYYY-MM-DD")
          : null,
        precio_ultima_compra: values.precio_ultima_compra,
      });
      message.success(`Stock sumado a ${insumoStock.nombre}`);
      setModalStockOpen(false);
      invalidate({ resource: "oficina/insumos", invalidates: ["list"] });
    } catch (err: any) {
      message.error(err.response?.data?.detail || "Error al sumar stock");
    } finally {
      setGuardandoStock(false);
    }
  };

  // Descargar Excel con Token JWT
  const exportarExcel = async () => {
    setDescargandoExcel(true);
    try {
      const response = await api.get("/oficina/reportes/excel?tipo=inventario", {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `Inventario_Global_${new Date().toISOString().slice(0, 10)}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      message.error("No se pudo generar el archivo Excel");
    } finally {
      setDescargandoExcel(false);
    }
  };

  // Filtrado en cliente sobre los datos cargados
  const datosFiltrados = (tableProps.dataSource || []).filter((item) =>
    item.nombre.toLowerCase().includes(busqueda.toLowerCase())
  );

  return (
    <Card>
      {/* CABECERA Y BOTONES DE ACCIÓN */}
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
          Catálogo de Insumos y Herramientas
        </Title>

        <Space wrap>
          <Input
            placeholder="Buscar por nombre..."
            prefix={<SearchOutlined />}
            allowClear
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ width: 230 }}
          />
          <Button
            icon={<FileExcelOutlined />}
            onClick={exportarExcel}
            loading={descargandoExcel}
          >
            Exportar Excel
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={abrirCrear}>
            Nuevo Insumo
          </Button>
        </Space>
      </div>

      {/* TABLA PRINCIPAL */}
      <Table
        {...tableProps}
        dataSource={datosFiltrados}
        rowKey="id"
        pagination={{ pageSize: 10, showSizeChanger: true }}
      >
        <Table.Column dataIndex="id" title="ID" width={65} />
        <Table.Column
          dataIndex="nombre"
          title="Insumo / Herramienta"
          render={(val, record: Insumo) => (
            <div>
              <strong>{val}</strong>
              {record.descripcion && (
                <div style={{ fontSize: 12, color: "#8c8c8c" }}>
                  {record.descripcion}
                </div>
              )}
            </div>
          )}
        />
        <Table.Column
          dataIndex="categoria"
          title="Categoría"
          render={(cat) => {
            const color =
              cat === "EQUIPO DE SEGURIDAD"
                ? "blue"
                : cat === "HERRAMIENTA MENOR"
                ? "purple"
                : "cyan";
            return <Tag color={color}>{cat}</Tag>;
          }}
        />
        <Table.Column
          dataIndex="tipo_control"
          title="Control"
          render={(tipo) =>
            tipo === "SERIE" ? (
              <Tag color="geekblue">Por Serie</Tag>
            ) : (
              <Tag color="default">Por Cantidad</Tag>
            )
          }
        />
        <Table.Column
          dataIndex="stock_actual"
          title="En Almacén"
          align="center"
          render={(stock: number, record: Insumo) => {
            const bajo = stock <= record.stock_minimo;
            return (
              <Tag
                color={bajo ? "error" : "success"}
                icon={bajo ? <WarningOutlined /> : undefined}
                style={{ fontWeight: "bold", fontSize: 13 }}
              >
                {stock} / mín. {record.stock_minimo}
              </Tag>
            );
          }}
        />
        <Table.Column
          dataIndex="precio_referencia"
          title="Precio Ref."
          align="right"
          render={(val) =>
            `$${Number(val).toLocaleString("es-MX", {
              minimumFractionDigits: 2,
            })}`
          }
        />
        <Table.Column
          title="Acciones"
          align="center"
          width={160}
          render={(_, record: Insumo) => (
            <Space>
              {record.tipo_control === "CANTIDAD" && (
                <Button
                  size="small"
                  type="dashed"
                  icon={<PlusSquareOutlined />}
                  title="Sumar entrada de stock"
                  onClick={() => abrirEntradaStock(record)}
                />
              )}
              <Button
                size="small"
                icon={<EditOutlined />}
                title="Editar insumo"
                onClick={() => abrirEditar(record)}
              />
              <Popconfirm
                title="¿Desactivar este insumo?"
                description="Se ocultará del catálogo sin borrar su historial."
                okText="Sí, desactivar"
                cancelText="Cancelar"
                onConfirm={() =>
                  desactivarInsumo(
                    { resource: "oficina/insumos", id: record.id },
                    { onSuccess: () => message.success("Insumo desactivado") }
                  )
                }
              >
                <Button size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </Space>
          )}
        />
      </Table>

      {/* =========================================================
          MODAL 1: CREAR / EDITAR INSUMO
          ========================================================= */}
      <Modal
        title={insumoEditando ? "Editar Insumo" : "Nuevo Insumo en Catálogo"}
        open={modalCrudOpen}
        onCancel={() => setModalCrudOpen(false)}
        onOk={() => formCrud.submit()}
        confirmLoading={creando || actualizando}
        okText="Guardar"
        cancelText="Cancelar"
        destroyOnClose
      >
        <Form form={formCrud} layout="vertical" onFinish={guardarInsumo}>
          <Form.Item
            name="nombre"
            label="Nombre del Insumo o Herramienta"
            rules={[{ required: true, message: "Escribe el nombre" }]}
          >
            <Input placeholder="Ej. Taladro Percutor Makita 1/2" />
          </Form.Item>

          <Form.Item name="descripcion" label="Descripción (Opcional)">
            <Input.TextArea rows={2} placeholder="Especificaciones, modelo o talla..." />
          </Form.Item>

          <Space style={{ display: "flex" }} size="middle">
            <Form.Item
              name="categoria"
              label="Categoría"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Select
                options={[
                  { value: "EQUIPO DE SEGURIDAD", label: "Equipo de Seguridad (EPP)" },
                  { value: "HERRAMIENTA MENOR", label: "Herramienta Eléctrica / Manual" },
                  { value: "CONSUMIBLE", label: "Consumible" },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="tipo_control"
              label="Tipo de Control"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Select
                disabled={Boolean(insumoEditando)}
                options={[
                  { value: "CANTIDAD", label: "Por Cantidad (Volumen)" },
                  { value: "SERIE", label: "Por Número de Serie" },
                ]}
              />
            </Form.Item>
          </Space>

          <Space style={{ display: "flex" }} size="middle">
            <Form.Item
              name="precio_referencia"
              label="Precio de Referencia (MXN)"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <InputNumber min={0} step={10} style={{ width: "100%" }} prefix="$" />
            </Form.Item>

            <Form.Item
              name="stock_minimo"
              label="Stock Mínimo de Alerta"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <InputNumber min={0} style={{ width: "100%" }} />
            </Form.Item>
          </Space>
        </Form>
      </Modal>

      {/* =========================================================
          MODAL 2: ENTRADA RÁPIDA DE CONSUMIBLES
          ========================================================= */}
      <Modal
        title={`Entrada de Stock: ${insumoStock?.nombre || ""}`}
        open={modalStockOpen}
        onCancel={() => setModalStockOpen(false)}
        onOk={() => formStock.submit()}
        confirmLoading={guardandoStock}
        okText="Sumar al Almacén"
        cancelText="Cancelar"
        destroyOnClose
      >
        <Form form={formStock} layout="vertical" onFinish={guardarEntradaStock}>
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
