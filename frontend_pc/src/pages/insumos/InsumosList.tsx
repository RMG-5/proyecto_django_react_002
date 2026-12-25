import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useDelete, useInvalidate, useCustomMutation } from "@refinedev/core";
import {
  Table,
  Button,
  Space,
  Tag,
  Input,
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
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useTablePagination } from "../../hooks/useTablePagination";
import { formatearMoneda } from "../../utils/formatters";
import { ModalInsumoForm } from "./components/ModalInsumoForm";
import type { Insumo } from "../../types/models";

const { Title, Text } = Typography;

export function InsumosList() {
  const { message } = App.useApp();
  const invalidate = useInvalidate();
  const paginationConfig = useTablePagination(10);

  const [mostrarInactivos, setMostrarInactivos] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<string | null>(null);
  const [filtroCategoria, setFiltroCategoria] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [insumoEditando, setInsumoEditando] = useState<Insumo | null>(null);

  const { tableProps } = useTable<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
    filters: {
      permanent: [
        { field: "solo_activos", operator: "eq", value: !mostrarInactivos },
      ],
    },
    syncWithLocation: false,
  });

  const { mutate: desactivarInsumo } = useDelete();
  const { mutate: reactivarMutate } = useCustomMutation();

  const reactivarInsumo = (id: number) => {
    reactivarMutate(
      { url: `/oficina/insumos/${id}/reactivar`, method: "post", values: {} },
      {
        onSuccess: () => {
          message.success("Insumo reactivado en el catálogo");
          invalidate({ resource: "oficina/insumos", invalidates: ["list"] });
        },
        onError: () => message.error("No se pudo reactivar el insumo"),
      },
    );
  };

  const datosFiltrados = (tableProps.dataSource || []).filter((item) => {
    return (
      item.nombre.toLowerCase().includes(busqueda.toLowerCase()) &&
      (!filtroTipo || item.tipo_control === filtroTipo) &&
      (!filtroCategoria || item.categoria === filtroCategoria)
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
            <Switch checked={mostrarInactivos} onChange={setMostrarInactivos} />
            <Text type="secondary" style={{ fontSize: 13 }}>
              Ver desactivados
            </Text>
          </Space>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setInsumoEditando(null);
              setModalOpen(true);
            }}
          >
            Nuevo Insumo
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
          title="Insumo / Herramienta"
          width={500}
          minWidth={300}
          render={(val, record: Insumo) => (
            <div>
              <strong>{val}</strong>
              {!record.activo && (
                <Tag color="default" style={{ marginLeft: 8 }}>
                  Desactivado
                </Tag>
              )}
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
          width={200}
          minWidth={150}
          align="center"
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
          width={160}
          minWidth={120}
          align="center"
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
          width={160}
          minWidth={120}
          align="center"
          render={(min) => <Tag color="orange">{min} Unidades</Tag>}
        />
        <Table.Column
          dataIndex="precio_referencia"
          title="Precio Ref."
          width={160}
          minWidth={120}
          align="center"
          render={(val) => formatearMoneda(val)}
        />
        <Table.Column
          title="Acciones"
          width={160}
          minWidth={120}
          align="center"
          render={(_, record: Insumo) => (
            <Space>
              <Button
                size="small"
                icon={<EditOutlined />}
                title="Editar insumo"
                onClick={() => {
                  setInsumoEditando(record);
                  setModalOpen(true);
                }}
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
                      {
                        onSuccess: () => message.success("Insumo desactivado"),
                      },
                    )
                  }
                >
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    title="Desactivar insumo"
                  />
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
      </ResponsiveTable>

      <ModalInsumoForm
        open={modalOpen}
        insumoEditando={insumoEditando}
        onClose={() => setModalOpen(false)}
      />
    </Card>
  );
}
