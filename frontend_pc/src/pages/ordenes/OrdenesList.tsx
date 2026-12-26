import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useInvalidate, useCustomMutation } from "@refinedev/core";
import {
  Table,
  Button,
  Space,
  Tag,
  Popconfirm,
  Typography,
  Card,
  App,
} from "antd";
import {
  CheckOutlined,
  CloseOutlined,
  StopOutlined,
  EyeOutlined,
} from "@ant-design/icons";
import { DraggableModal } from "../../components/DraggableModal";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useTablePagination } from "../../hooks/useTablePagination";
import { formatearFecha, resolverUrlMedia } from "../../utils/formatters";
import { OrdenesFiltros } from "./components/OrdenesFiltros";
import { ModalNuevaOrden } from "./components/ModalNuevaOrden";
import { ModalRechazoOrden } from "./components/ModalRechazoOrden";
import type { OrdenOficina, DetalleOrden } from "../../types/models";

const { Title, Text } = Typography;

const MAPA_TIPO: Record<string, { color: string; texto: string }> = {
  ENTREGA: { color: "blue", texto: "Entrega" },
  DEVOLUCION: { color: "cyan", texto: "Devolución" },
  TRASPASO: { color: "purple", texto: "Traspaso" },
  REEMPLAZO_ROTURA: { color: "volcano", texto: "Reemplazo Rotura" },
};

const MAPA_ESTATUS: Record<string, { color: string; texto: string }> = {
  PENDIENTE: { color: "warning", texto: "Pendiente" },
  APROBADA: { color: "processing", texto: "En Almacén" },
  COMPLETADA: { color: "success", texto: "Completada" },
  RECHAZADA: { color: "error", texto: "Rechazada" },
  CANCELADA: { color: "default", texto: "Cancelada" },
};

export function OrdenesList() {
  const { message } = App.useApp();
  const invalidate = useInvalidate();
  const paginationConfig = useTablePagination(10);

  const { tableProps } = useTable<OrdenOficina>({
    resource: "oficina/ordenes",
    pagination: { mode: "off" },
    syncWithLocation: false,
  });

  const { mutate: ejecutarAccion, isPending: procesandoAccion } =
    useCustomMutation();

  const [busqueda, setBusqueda] = useState("");
  const [filtroEstatus, setFiltroEstatus] = useState<string | null>(null);
  const [filtroTipo, setFiltroTipo] = useState<string | null>(null);

  const [modalCrearOpen, setModalCrearOpen] = useState(false);
  const [ordenRechazar, setOrdenRechazar] = useState<OrdenOficina | null>(null);
  const [fotoModalUrl, setFotoModalUrl] = useState<string | null>(null);

  const refrescar = () =>
    invalidate({ resource: "oficina/ordenes", invalidates: ["list"] });

  const aprobarOrden = (ordenId: number) => {
    ejecutarAccion(
      {
        url: `/oficina/ordenes/${ordenId}/aprobar`,
        method: "post",
        values: {},
      },
      {
        onSuccess: () => {
          message.success(`Orden #${ordenId} aprobada y enviada a almacén`);
          refrescar();
        },
        onError: (err) =>
          message.error(err.message || "No se pudo aprobar la orden"),
      },
    );
  };

  const cancelarOrden = (ordenId: number) => {
    ejecutarAccion(
      {
        url: `/ordenes/${ordenId}/cancelar`,
        method: "post",
        values: { motivo_cancelacion: "Cancelada desde oficina" },
      },
      {
        onSuccess: () => {
          message.info(`Orden #${ordenId} cancelada`);
          refrescar();
        },
        onError: (err) =>
          message.error(err.message || "No se pudo cancelar la orden"),
      },
    );
  };

  const datosFiltrados = (tableProps.dataSource || []).filter((o) => {
    const texto =
      `#${o.id} ${o.trabajador_origen_nombre || ""} ${o.trabajador_destino_nombre || ""}`.toLowerCase();
    return (
      texto.includes(busqueda.toLowerCase()) &&
      (!filtroEstatus || o.estatus === filtroEstatus) &&
      (!filtroTipo || o.tipo_movimiento === filtroTipo)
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
          Órdenes de Movimiento y Solicitudes
        </Title>
        <OrdenesFiltros
          busqueda={busqueda}
          onBusquedaChange={setBusqueda}
          filtroTipo={filtroTipo}
          onFiltroTipoChange={setFiltroTipo}
          filtroEstatus={filtroEstatus}
          onFiltroEstatusChange={setFiltroEstatus}
          onNuevaOrden={() => setModalCrearOpen(true)}
        />
      </div>

      <ResponsiveTable
        loading={tableProps.loading}
        dataSource={datosFiltrados}
        rowKey="id"
        pagination={paginationConfig}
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
          width={200}
          minWidth={150}
          align="center"
          render={(tipo) => {
            const info = MAPA_TIPO[tipo] || { color: "default", texto: tipo };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />
        <Table.Column
          title="Trabajador(es)"
          width={300}
          minWidth={180}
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
          width={500}
          minWidth={300}
          render={(detalles: DetalleOrden[]) => (
            <Space wrap size={[4, 4]}>
              {detalles?.map((d) => (
                <div key={d.id}>
                  <strong>{d.cantidad}x</strong> {d.insumo_nombre}
                  <Text style={{ fontSize: 12, color: "#1677ff" }}>
                    {d.numero_serie ? ` (${d.numero_serie})` : ""}
                  </Text>
                </div>
              ))}
            </Space>
          )}
        />
        <Table.Column
          dataIndex="motivo"
          title="Motivo / Evidencia"
          width={300}
          minWidth={180}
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
          width={160}
          minWidth={120}
          align="center"
          render={(est) => {
            const info = MAPA_ESTATUS[est] || { color: "default", texto: est };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />
        <Table.Column
          title="Acciones"
          width={250}
          minWidth={200}
          align="center"
          render={(_, record: OrdenOficina) => {
            if (record.estatus === "PENDIENTE") {
              return (
                <Space>
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    icon={<CheckOutlined />}
                    title="Aprobar solicitud"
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
                    onClick={() => setOrdenRechazar(record)}
                  >
                    Rechazar
                  </Button>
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
                  <Button
                    size="small"
                    danger
                    icon={<StopOutlined />}
                    title="Cancelar solicitud"
                  >
                    Cancelar
                  </Button>
                </Popconfirm>
              );
            }
            return (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {formatearFecha(record.fecha_creacion)}
              </Text>
            );
          }}
        />
      </ResponsiveTable>

      <ModalNuevaOrden
        open={modalCrearOpen}
        onClose={() => setModalCrearOpen(false)}
        onSuccess={refrescar}
      />
      <ModalRechazoOrden
        open={Boolean(ordenRechazar)}
        orden={ordenRechazar}
        onClose={() => setOrdenRechazar(null)}
        onSuccess={refrescar}
      />

      <DraggableModal
        title="Evidencia Adjunta por Trabajador"
        open={Boolean(fotoModalUrl)}
        onCancel={() => setFotoModalUrl(null)}
        footer={null}
        centered
      >
        {fotoModalUrl && (
          <div style={{ textAlign: "center" }}>
            <img
              src={resolverUrlMedia(fotoModalUrl) || ""}
              alt="Evidencia adjunta"
              style={{ maxWidth: "100%", maxHeight: "70vh", borderRadius: 8 }}
            />
          </div>
        )}
      </DraggableModal>
    </Card>
  );
}
