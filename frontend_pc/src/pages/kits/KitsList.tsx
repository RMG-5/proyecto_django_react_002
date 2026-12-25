import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useDelete } from "@refinedev/core";
import {
  Table,
  Button,
  Space,
  Tag,
  Input,
  Popconfirm,
  Typography,
  Card,
  App,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  AppstoreAddOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useTablePagination } from "../../hooks/useTablePagination";
import { ModalKitForm } from "./components/ModalKitForm";
import type { Kit, DetalleKit } from "../../types/models";

const { Title } = Typography;

export function KitsList() {
  const { message } = App.useApp();
  const paginationConfig = useTablePagination(10);

  const { tableProps } = useTable<Kit>({
    resource: "oficina/kits",
    pagination: { mode: "off" },
    syncWithLocation: false,
  });

  const { mutate: eliminarKit } = useDelete();
  const [busqueda, setBusqueda] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [kitEditando, setKitEditando] = useState<Kit | null>(null);

  const listaCompleta = tableProps.dataSource || [];
  const datosFiltrados = listaCompleta.filter((k) =>
    k.nombre.toLowerCase().includes(busqueda.toLowerCase()),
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
          <Button
            type="primary"
            icon={<AppstoreAddOutlined />}
            onClick={() => {
              setKitEditando(null);
              setModalOpen(true);
            }}
          >
            Nuevo Kit
          </Button>
        </Space>
      </div>

      <ResponsiveTable
        loading={tableProps.loading}
        dataSource={datosFiltrados}
        rowKey="id"
        pagination={paginationConfig}
      >
        <Table.Column dataIndex="id" title="ID" width={80} />
        <Table.Column
          dataIndex="nombre"
          title="Nombre del Kit"
          width={300}
          minWidth={150}
          render={(val, record: Kit) => (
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
          width={160}
          minWidth={120}
          align="center"
          render={(_, record: Kit) => (
            <Space>
              <Button
                size="small"
                icon={<EditOutlined />}
                title="Editar kit"
                onClick={() => {
                  setKitEditando(record);
                  setModalOpen(true);
                }}
              />
              <Popconfirm
                title="¿Eliminar este Kit?"
                description="Esta acción no afecta las órdenes ya entregadas."
                okText="Sí, eliminar"
                cancelText="Cancelar"
                onConfirm={() =>
                  eliminarKit(
                    { resource: "oficina/kits", id: record.id },
                    { onSuccess: () => message.success("Kit eliminado") },
                  )
                }
              >
                <Button
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  title="Eliminar kit"
                />
              </Popconfirm>
            </Space>
          )}
        />
      </ResponsiveTable>

      <ModalKitForm
        open={modalOpen}
        kitEditando={kitEditando}
        kitsExistentes={listaCompleta}
        onClose={() => setModalOpen(false)}
      />
    </Card>
  );
}
