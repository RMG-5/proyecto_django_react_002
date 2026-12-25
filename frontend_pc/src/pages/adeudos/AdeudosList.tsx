import { useState } from "react";
import { useCustom } from "@refinedev/core";
import {
  Table,
  Button,
  Space,
  Tag,
  Input,
  Select,
  Typography,
  Card,
  Statistic,
  Tooltip,
} from "antd";
import {
  CheckCircleOutlined,
  SearchOutlined,
  DollarOutlined,
  WarningOutlined,
  HistoryOutlined,
} from "@ant-design/icons";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useTablePagination } from "../../hooks/useTablePagination";
import { formatearMoneda, formatearFecha } from "../../utils/formatters";
import { ModalSaldarAdeudo } from "./components/ModalSaldarAdeudo";
import type { AdeudoOficina } from "../../types/models";

const { Title, Text } = Typography;

export function AdeudosList() {
  const paginationConfig = useTablePagination(10);
  const [soloPendientes, setSoloPendientes] = useState<boolean>(true);
  const [busqueda, setBusqueda] = useState("");
  const [adeudoSeleccionado, setAdeudoSeleccionado] =
    useState<AdeudoOficina | null>(null);

  const { query } = useCustom<AdeudoOficina[]>({
    url: "/oficina/adeudos",
    method: "get",
    config: { query: { solo_pendientes: soloPendientes } },
  });

  const adeudos = query.data?.data || [];

  const datosFiltrados = adeudos.filter((a) => {
    const texto =
      `${a.insumo_nombre} ${a.trabajador_nombre || ""} ${a.numero_serie || ""} #${a.id}`.toLowerCase();
    return texto.includes(busqueda.toLowerCase());
  });

  const totalPendiente = datosFiltrados
    .filter((a) => a.estatus_pago === "PENDIENTE")
    .reduce((acc, item) => acc + (Number(item.costo_herramienta) || 0), 0);

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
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
              placeholder="Buscar trabajador, herramienta o serie..."
              prefix={<SearchOutlined />}
              allowClear
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              style={{ width: 260 }}
            />
            <Select
              style={{ width: 195 }}
              value={soloPendientes}
              onChange={setSoloPendientes}
              options={[
                { value: true, label: "Solo Pendientes de Pago" },
                { value: false, label: "Historial Completo" },
              ]}
            />
          </Space>
        </div>

        <ResponsiveTable
          dataSource={datosFiltrados}
          loading={query.isFetching}
          rowKey="id"
          pagination={paginationConfig}
        >
          <Table.Column
            dataIndex="id"
            title="Folio"
            width={120}
            minWidth={100}
            align="center"
            render={(id) => <strong>#{id}</strong>}
          />
          <Table.Column
            dataIndex="insumo_nombre"
            title="Herramienta / Insumo Extraviado"
            width={500}
            minWidth={300}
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
          <Table.Column
            dataIndex="trabajador_nombre"
            title="Trabajador"
            width={300}
            minWidth={180}
            render={(nombre, record: AdeudoOficina) => (
              <Space direction="vertical" size={2}>
                <span>{nombre || "—"}</span>
                {record.es_etapa_anterior && (
                  <Tooltip title="Adeudo generado antes de la última baja/reingreso del trabajador">
                    <Tag color="volcano" icon={<HistoryOutlined />}>
                      Etapa Anterior
                    </Tag>
                  </Tooltip>
                )}
              </Space>
            )}
          />
          <Table.Column
            dataIndex="fecha_incidente"
            title="Fecha del Incidente"
            width={200}
            minWidth={120}
            align="center"
            render={(fecha) => formatearFecha(fecha)}
          />
          <Table.Column
            dataIndex="costo_herramienta"
            title="Monto a Cubrir"
            width={200}
            minWidth={120}
            align="center"
            render={(val) => <strong>{formatearMoneda(val)} MXN</strong>}
          />
          <Table.Column
            dataIndex="estatus_pago"
            title="Estatus"
            width={250}
            minWidth={150}
            align="center"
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
            width={250}
            minWidth={150}
            align="center"
            render={(_, record: AdeudoOficina) =>
              record.estatus_pago === "PENDIENTE" ? (
                <Button
                  size="small"
                  type="primary"
                  ghost
                  icon={<CheckCircleOutlined />}
                  title="Marcar insumo como pagado"
                  onClick={() => setAdeudoSeleccionado(record)}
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
        </ResponsiveTable>

        <ModalSaldarAdeudo
          adeudo={adeudoSeleccionado}
          onClose={() => setAdeudoSeleccionado(null)}
          onSuccess={() => query.refetch()}
        />
      </Card>
    </Space>
  );
}
