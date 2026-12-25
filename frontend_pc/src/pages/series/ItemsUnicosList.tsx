import { useState } from "react";
import { useTable } from "@refinedev/antd";
import {
  Table,
  Button,
  Space,
  Tag,
  Input,
  Select,
  Typography,
  Card,
} from "antd";
import {
  BarcodeOutlined,
  EditOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useTablePagination } from "../../hooks/useTablePagination";
import { formatearMoneda } from "../../utils/formatters";
import { ModalRegistrarSerie } from "./components/ModalRegistrarSerie";
import { ModalEditarSerie } from "./components/ModalEditarSerie";
import type { ItemUnico } from "../../types/models";

const { Title } = Typography;

const MAPA_ESTADO_FISICO: Record<string, { color: string; texto: string }> = {
  NUEVO: { color: "green", texto: "Nuevo" },
  BUENO: { color: "blue", texto: "Usado - Buen Estado" },
  DESGASTADO: { color: "orange", texto: "Desgastado" },
  DANADO: { color: "red", texto: "Dañado / Inservible" },
};

const MAPA_UBICACION: Record<string, { color: string; texto: string }> = {
  EN_ALMACEN: { color: "success", texto: "En Almacén" },
  ASIGNADO: { color: "processing", texto: "Asignado" },
  EN_REPARACION: { color: "warning", texto: "En Reparación" },
  BAJA_DETERIORO: { color: "error", texto: "Baja por Deterioro" },
  BAJA_PERDIDA: { color: "volcano", texto: "Baja por Pérdida" },
};

export function ItemsUnicosList() {
  const paginationConfig = useTablePagination(10);

  const { tableProps } = useTable<ItemUnico>({
    resource: "oficina/items-unicos",
    pagination: { mode: "off" },
    syncWithLocation: false,
  });

  const [busqueda, setBusqueda] = useState("");
  const [filtroEstatus, setFiltroEstatus] = useState<string | null>(null);

  const [modalCrearOpen, setModalCrearOpen] = useState(false);
  const [itemEditando, setItemEditando] = useState<ItemUnico | null>(null);

  const datosFiltrados = (tableProps.dataSource || []).filter((item) => {
    const coincideTexto =
      item.numero_serie.toLowerCase().includes(busqueda.toLowerCase()) ||
      item.insumo_nombre.toLowerCase().includes(busqueda.toLowerCase());
    const coincideEstatus =
      !filtroEstatus || item.estatus_ubicacion === filtroEstatus;
    return coincideTexto && coincideEstatus;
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
          Control de Activos Físicos (Números de Serie)
        </Title>

        <Space wrap>
          <Input
            placeholder="Buscar serie o herramienta..."
            prefix={<SearchOutlined />}
            allowClear
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ width: 230 }}
          />
          <Select
            allowClear
            placeholder="Filtrar por ubicación"
            style={{ width: 190 }}
            value={filtroEstatus}
            onChange={(val) => setFiltroEstatus(val || null)}
            options={[
              { value: "EN_ALMACEN", label: "En Almacén" },
              { value: "ASIGNADO", label: "Asignado a Trabajador" },
              { value: "EN_REPARACION", label: "En Reparación" },
              { value: "BAJA_DETERIORO", label: "Baja por Deterioro" },
              { value: "BAJA_PERDIDA", label: "Baja por Pérdida" },
            ]}
          />
          <Button
            type="primary"
            icon={<BarcodeOutlined />}
            onClick={() => setModalCrearOpen(true)}
          >
            Registrar Serie
          </Button>
        </Space>
      </div>

      <ResponsiveTable
        loading={tableProps.loading}
        dataSource={datosFiltrados}
        rowKey="id"
        pagination={paginationConfig}
      >
        <Table.Column
          dataIndex="numero_serie"
          title="Número de Serie"
          width={200}
          minWidth={150}
          align="center"
          render={(sn) => (
            <Tag color="geekblue">
              <strong>{sn}</strong>
            </Tag>
          )}
        />
        <Table.Column
          dataIndex="insumo_nombre"
          title="Herramienta / Equipo"
          width={500}
          minWidth={300}
        />
        <Table.Column
          dataIndex="estado_fisico"
          title="Estado Físico"
          width={250}
          minWidth={150}
          align="center"
          render={(est) => {
            const info = MAPA_ESTADO_FISICO[est] || {
              color: "default",
              texto: est,
            };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />
        <Table.Column
          dataIndex="estatus_ubicacion"
          title="Ubicación Actual"
          width={250}
          minWidth={150}
          align="center"
          render={(ubi) => {
            const info = MAPA_UBICACION[ubi] || {
              color: "default",
              texto: ubi,
            };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />
        <Table.Column
          dataIndex="costo_compra"
          title="Costo Compra"
          width={160}
          minWidth={120}
          align="center"
          render={(val) => formatearMoneda(val)}
        />
        <Table.Column
          dataIndex="fecha_compra"
          title="Fecha Compra"
          width={160}
          minWidth={120}
          align="center"
          render={(f) => f || "—"}
        />
        <Table.Column
          title="Acciones"
          width={160}
          minWidth={120}
          align="center"
          render={(_, record: ItemUnico) => (
            <Button
              size="small"
              icon={<EditOutlined />}
              disabled={record.estatus_ubicacion === "ASIGNADO"}
              title={
                record.estatus_ubicacion === "ASIGNADO"
                  ? "No se puede editar ubicación mientras esté asignado a un trabajador"
                  : "Actualizar estado o enviar a reparación"
              }
              onClick={() => setItemEditando(record)}
            >
              Estado
            </Button>
          )}
        />
      </ResponsiveTable>

      <ModalRegistrarSerie
        open={modalCrearOpen}
        onClose={() => setModalCrearOpen(false)}
      />
      <ModalEditarSerie
        item={itemEditando}
        onClose={() => setItemEditando(null)}
      />
    </Card>
  );
}
