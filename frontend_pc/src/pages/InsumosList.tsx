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
  Switch,
  App,
} from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  SearchOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import api from "../api/axios";

const { Title, Text } = Typography;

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

  const [mostrarInactivos, setMostrarInactivos] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<string | null>(null);
  const [filtroCategoria, setFiltroCategoria] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(12);

  // Tabla conectada a GET /api/oficina/insumos
  const { tableProps } = useTable<Insumo>({
    resource: "oficina/insumos",
    filters: {
      permanent: [{ field: "solo_activos", operator: "eq", value: !mostrarInactivos }],
    },
    syncWithLocation: false,
  });

  const { mutate: crearInsumo, isPending: creando } = useCreate();
  const { mutate: actualizarInsumo, isPending: actualizando } = useUpdate();
  const { mutate: desactivarInsumo } = useDelete();

  const [modalCrudOpen, setModalCrudOpen] = useState(false);
  const [insumoEditando, setInsumoEditando] = useState<Insumo | null>(null);
  const [formCrud] = Form.useForm();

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

  const guardarInsumo = (values: any) => {
    if (insumoEditando) {
      actualizarInsumo(
        { resource: "oficina/insumos", id: insumoEditando.id, values },
        {
          onSuccess: () => {
            message.success("Insumo actualizado correctamente");
            setModalCrudOpen(false);
          },
        }
      );
    } else {
      crearInsumo(
        { resource: "oficina/insumos", values },
        {
          onSuccess: () => {
            message.success("Insumo registrado en el catálogo");
            setModalCrudOpen(false);
          },
        }
      );
    }
  };

  const reactivarInsumo = async (id: number) => {
    try {
      await api.post(`/oficina/insumos/${id}/reactivar`);
      message.success("Insumo reactivado en el catálogo");
      invalidate({ resource: "oficina/insumos", invalidates: ["list"] });
    } catch {
      message.error("No se pudo reactivar el insumo");
    }
  };

  const datosFiltrados = (tableProps.dataSource || []).filter((item) => {
    const coincideTexto = item.nombre.toLowerCase().includes(busqueda.toLowerCase());
    const coincideTipo = !filtroTipo || item.tipo_control === filtroTipo;
    const coincideCat = !filtroCategoria || item.categoria === filtroCategoria;
    return coincideTexto && coincideTipo && coincideCat;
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
          Catálogo Maestro de Insumos y Herramientas
        </Title>

        <Space wrap>
          <Input
            placeholder="Buscar por nombre..."
            prefix={<SearchOutlined />}
            allowClear
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ width: 210 }}
          />
          <Select
            allowClear
            placeholder="Filtrar por tipo"
            style={{ width: 165 }}
            value={filtroTipo}
            onChange={(val) => setFiltroTipo(val || null)}
            options={[
              { value: "CANTIDAD", label: "Por Cantidad" },
              { value: "SERIE", label: "Por Número de Serie" },
            ]}
          />
          <Select
            allowClear
            placeholder="Categoría"
            style={{ width: 190 }}
            value={filtroCategoria}
            onChange={(val) => setFiltroCategoria(val || null)}
            options={[
              { value: "EQUIPO DE SEGURIDAD", label: "Equipo de Seguridad" },
              { value: "HERRAMIENTA MENOR", label: "Herramienta Menor" },
              { value: "CONSUMIBLE", label: "Consumible" },
            ]}
          />
          <Space>
            <Switch
              checked={mostrarInactivos}
              onChange={(checked) => setMostrarInactivos(checked)}
            />
            <Text type="secondary" style={{ fontSize: 13 }}>
              Ver desactivados
            </Text>
          </Space>
          <Button type="primary" icon={<PlusOutlined />} onClick={abrirCrear}>
            Nuevo Insumo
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
        <Table.Column dataIndex="id" title="ID" width={65} />
        <Table.Column
          dataIndex="nombre"
          title="Insumo / Herramienta"
          render={(val, record: Insumo) => (
            <div>
              <strong>{val}</strong>
              {!record.activo && (
                <Tag color="default" style={{ marginLeft: 8 }}>
                  Desactivado
                </Tag>
              )}
              {record.descripcion && (
                <div style={{ fontSize: 12, color: "#8c8c8c" }}>{record.descripcion}</div>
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
          title="Tipo de Control"
          render={(tipo) =>
            tipo === "SERIE" ? (
              <Tag color="geekblue">Por Serie</Tag>
            ) : (
              <Tag color="default">Por Cantidad</Tag>
            )
          }
        />
        <Table.Column
          dataIndex="stock_minimo"
          title="Mínimo Alerta"
          align="center"
          render={(min) => <Tag color="orange">{min} Unidades</Tag>}
        />
        <Table.Column
          dataIndex="precio_referencia"
          title="Precio Ref."
          align="right"
          render={(val) =>
            `$${Number(val).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`
          }
        />
        <Table.Column
          title="Acciones"
          align="center"
          width={140}
          render={(_, record: Insumo) => (
            <Space>
              <Button
                size="small"
                icon={<EditOutlined />}
                title="Editar insumo"
                onClick={() => abrirEditar(record)}
              />
              {record.activo ? (
                <Popconfirm
                  title="¿Desactivar este insumo?"
                  description="Se ocultará del catálogo activo sin borrar su historial."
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
              ) : (
                <Button
                  size="small"
                  type="primary"
                  ghost
                  icon={<UndoOutlined />}
                  title="Reactivar insumo"
                  onClick={() => reactivarInsumo(record.id)}
                />
              )}
            </Space>
          )}
        />
      </Table>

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
    </Card>
  );
}