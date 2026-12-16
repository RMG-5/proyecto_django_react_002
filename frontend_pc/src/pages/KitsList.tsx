import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useCreate, useUpdate, useDelete, useList } from "@refinedev/core";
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
  App,
  Divider,
} from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  MinusCircleOutlined,
  AppstoreAddOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import type { Insumo } from "./InsumosList";

const { Title, Text } = Typography;

export interface DetalleKit {
  id?: number;
  insumo_id: number;
  insumo_nombre?: string;
  cantidad: number;
}

export interface Kit {
  id: number;
  nombre: string;
  descripcion: string;
  activo: boolean;
  items: DetalleKit[];
}

export function KitsList() {
  const { message } = App.useApp();

  const { tableProps } = useTable<Kit>({
    resource: "oficina/kits",
    syncWithLocation: false,
  });

  const { query: insumosQuery } = useList<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
  });
  const listaInsumos = insumosQuery.data?.data || [];

  const { mutate: crearKit, isPending: creando } = useCreate();
  const { mutate: actualizarKit, isPending: actualizando } = useUpdate();
  const { mutate: eliminarKit } = useDelete();

  const [busqueda, setBusqueda] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [modalOpen, setModalOpen] = useState(false);
  const [kitEditando, setKitEditando] = useState<Kit | null>(null);
  const [form] = Form.useForm();

  const abrirCrear = () => {
    setKitEditando(null);
    form.resetFields();
    form.setFieldsValue({
      activo: true,
      items: [{ insumo_id: undefined, cantidad: 1 }],
    });
    setModalOpen(true);
  };

  const abrirEditar = (record: Kit) => {
    setKitEditando(record);
    form.setFieldsValue({
      nombre: record.nombre,
      descripcion: record.descripcion,
      activo: record.activo,
      items: record.items.map((item) => ({
        insumo_id: item.insumo_id,
        cantidad: item.cantidad,
      })),
    });
    setModalOpen(true);
  };

  const guardarKit = (values: any) => {
    const itemsLimpios = (values.items || []).filter(
      (i: any) => i && i.insumo_id && i.cantidad > 0
    );

    if (itemsLimpios.length === 0) {
      message.warning("Debes agregar al menos un insumo al Kit.");
      return;
    }

    const idsUnicos = new Set(itemsLimpios.map((i: any) => i.insumo_id));
    if (idsUnicos.size !== itemsLimpios.length) {
      message.error("No repitas el mismo insumo en dos renglones; suma su cantidad en uno solo.");
      return;
    }

    const payload = {
      nombre: values.nombre,
      descripcion: values.descripcion || "",
      activo: true,
      items: itemsLimpios,
    };

    if (kitEditando) {
      actualizarKit(
        { resource: "oficina/kits", id: kitEditando.id, values: payload },
        {
          onSuccess: () => {
            message.success("Kit actualizado correctamente");
            setModalOpen(false);
          },
        }
      );
    } else {
      crearKit(
        { resource: "oficina/kits", values: payload },
        {
          onSuccess: () => {
            message.success("Kit creado exitosamente");
            setModalOpen(false);
          },
        }
      );
    }
  };

  const datosFiltrados = (tableProps.dataSource || []).filter((k) =>
    k.nombre.toLowerCase().includes(busqueda.toLowerCase())
  );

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
          Constructor de Kits Predefinidos
        </Title>

        <Space wrap>
          <Input
            placeholder="Buscar kit..."
            prefix={<SearchOutlined />}
            allowClear
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ width: 220 }}
          />
          <Button type="primary" icon={<AppstoreAddOutlined />} onClick={abrirCrear}>
            Nuevo Kit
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
          pageSizeOptions: ["10", "20", "50"],
          onShowSizeChange: (_, size) => setPageSize(size),
        }}
      >
        <Table.Column dataIndex="id" title="ID" width={65} />
        <Table.Column
          dataIndex="nombre"
          title="Nombre del Kit"
          width={240}
          render={(val, record: Kit) => (
            <div>
              <strong>{val}</strong>
              {record.descripcion && (
                <div style={{ fontSize: 12, color: "#8c8c8c" }}>{record.descripcion}</div>
              )}
            </div>
          )}
        />
        <Table.Column
          dataIndex="items"
          title="Contenido del Kit"
          render={(items: DetalleKit[]) => (
            <Space wrap size={[4, 6]}>
              {items?.map((item, idx) => (
                <Tag key={idx} color="blue">
                  <strong>{item.cantidad}x</strong> {item.insumo_nombre}
                </Tag>
              ))}
            </Space>
          )}
        />
        <Table.Column
          title="Acciones"
          align="center"
          width={140}
          render={(_, record: Kit) => (
            <Space>
              <Button
                size="small"
                icon={<EditOutlined />}
                title="Editar kit"
                onClick={() => abrirEditar(record)}
              />
              <Popconfirm
                title="¿Eliminar este Kit?"
                description="Esta acción no afecta las órdenes ya entregadas."
                okText="Sí, eliminar"
                cancelText="Cancelar"
                onConfirm={() =>
                  eliminarKit(
                    { resource: "oficina/kits", id: record.id },
                    { onSuccess: () => message.success("Kit eliminado") }
                  )
                }
              >
                <Button size="small" danger icon={<DeleteOutlined />} title="Eliminar kit" />
              </Popconfirm>
            </Space>
          )}
        />
      </Table>

      <Modal
        title={kitEditando ? `Editar Kit: ${kitEditando.nombre}` : "Crear Nuevo Kit"}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={creando || actualizando}
        okText="Guardar Kit"
        cancelText="Cancelar"
        width={620}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={guardarKit}>
          <Form.Item
            name="nombre"
            label="Nombre del Kit"
            rules={[{ required: true, message: "Ej. Kit Soldador, Kit Ingreso..." }]}
          >
            <Input placeholder="Ej. Kit Soldador Completo" />
          </Form.Item>

          <Form.Item name="descripcion" label="Descripción (Opcional)">
            <Input placeholder="Breve descripción de uso o puesto al que aplica..." />
          </Form.Item>

          <Divider orientation="left" plain>
            <Text type="secondary">Insumos y Cantidades que incluye</Text>
          </Divider>

          <Form.List name="items">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }) => (
                  <Space key={key} style={{ display: "flex", marginBottom: 8 }} align="baseline">
                    <Form.Item
                      {...restField}
                      name={[name, "insumo_id"]}
                      rules={[{ required: true, message: "Selecciona un insumo" }]}
                      style={{ width: 380, marginBottom: 0 }}
                    >
                      <Select
                        showSearch
                        placeholder="Selecciona herramienta o EPP..."
                        optionFilterProp="label"
                        options={listaInsumos.map((ins) => ({
                          value: ins.id,
                          label: `${ins.nombre} (${ins.tipo_control === "SERIE" ? "Serie" : "Cant."})`,
                        }))}
                      />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, "cantidad"]}
                      rules={[{ required: true, message: "Cant." }]}
                      style={{ width: 110, marginBottom: 0 }}
                    >
                      <InputNumber min={1} max={100} placeholder="Cant." style={{ width: "100%" }} />
                    </Form.Item>

                    {fields.length > 1 && (
                      <MinusCircleOutlined
                        onClick={() => remove(name)}
                        style={{ color: "#ff4d4f", fontSize: 18, cursor: "pointer" }}
                      />
                    )}
                  </Space>
                ))}

                <Form.Item style={{ marginTop: 12, marginBottom: 0 }}>
                  <Button
                    type="dashed"
                    onClick={() => add({ insumo_id: undefined, cantidad: 1 })}
                    block
                    icon={<PlusOutlined />}
                  >
                    Agregar otro insumo al Kit
                  </Button>
                </Form.Item>
              </>
            )}
          </Form.List>
        </Form>
      </Modal>
    </Card>
  );
}