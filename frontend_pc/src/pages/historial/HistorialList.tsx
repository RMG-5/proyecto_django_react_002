import { useState, useMemo } from "react";
import { useList, useCustom } from "@refinedev/core";
import { Table, Button, Space, Tag, Select, Typography, Card, App } from "antd";
import {
  FileExcelOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import api from "../../api/axios";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useTablePagination } from "../../hooks/useTablePagination";
import { formatearFecha } from "../../utils/formatters";
import type { Insumo, UsuarioAdmin, HistorialLog } from "../../types/models";

const { Title, Text } = Typography;

const MAPA_ACCION: Record<string, { color: string; texto: string }> = {
  ENTREGA: { color: "blue", texto: "Entrega" },
  DEVOLUCION: { color: "cyan", texto: "Devolución" },
  TRASPASO: { color: "purple", texto: "Traspaso" },
  REEMPLAZO_ROTURA: { color: "volcano", texto: "Reemplazo Rotura" },
  BAJA_PERDIDA: { color: "red", texto: "Baja por Pérdida" },
  BAJA_DETERIORO: { color: "orange", texto: "Baja Deterioro" },
};

export function HistorialList() {
  const { message } = App.useApp();
  const paginationConfig = useTablePagination(10);

  const [filtroTrabajador, setFiltroTrabajador] = useState<number | null>(null);
  const [filtroInsumo, setFiltroInsumo] = useState<number | null>(null);
  const [filtroAccion, setFiltroAccion] = useState<string | null>(null);
  const [descargandoExcel, setDescargandoExcel] = useState(false);

  // Parámetros dinámicos para useCustom (Refine vuelve a consultar automáticamente al cambiar)
  const queryParams = useMemo(() => {
    const params: Record<string, unknown> = {};
    if (filtroTrabajador) params.trabajador_id = filtroTrabajador;
    if (filtroInsumo) params.insumo_id = filtroInsumo;
    if (filtroAccion) params.tipo_accion = filtroAccion;
    return params;
  }, [filtroTrabajador, filtroInsumo, filtroAccion]);

  const { query: historialQuery } = useCustom<HistorialLog[]>({
    url: "/oficina/historial",
    method: "get",
    config: { query: queryParams },
  });

  const { query: usuariosQuery } = useList<UsuarioAdmin>({
    resource: "oficina/usuarios",
    pagination: { mode: "off" },
  });

  const { query: insumosQuery } = useList<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
  });

  const logs = historialQuery.data?.data || [];
  const listaUsuarios = usuariosQuery.data?.data || [];
  const listaInsumos = insumosQuery.data?.data || [];

  const exportarHistorialExcel = async () => {
    setDescargandoExcel(true);
    try {
      const response = await api.get("/oficina/reportes/excel?tipo=historial", {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `Auditoria_Movimientos_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      message.error("No se pudo generar el reporte de auditoría en Excel");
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
          Bitácora Inmutable de Auditoría
        </Title>

        <Space wrap>
          <Select
            showSearch
            allowClear
            placeholder="Filtrar por empleado..."
            optionFilterProp="label"
            style={{ width: 220 }}
            value={filtroTrabajador}
            onChange={(val) => setFiltroTrabajador(val || null)}
            options={listaUsuarios.map((u) => ({
              value: u.id,
              label:
                u.first_name || u.last_name
                  ? `${u.first_name} ${u.last_name} (${u.username})`
                  : u.username,
            }))}
          />

          <Select
            showSearch
            allowClear
            placeholder="Filtrar por herramienta..."
            optionFilterProp="label"
            style={{ width: 220 }}
            value={filtroInsumo}
            onChange={(val) => setFiltroInsumo(val || null)}
            options={listaInsumos.map((ins) => ({
              value: ins.id,
              label: ins.nombre,
            }))}
          />

          <Select
            allowClear
            placeholder="Tipo de acción"
            style={{ width: 185 }}
            value={filtroAccion}
            onChange={(val) => setFiltroAccion(val || null)}
            options={[
              { value: "ENTREGA", label: "Entrega" },
              { value: "DEVOLUCION", label: "Devolución" },
              { value: "TRASPASO", label: "Traspaso en Campo" },
              { value: "REEMPLAZO_ROTURA", label: "Reemplazo por Rotura" },
              { value: "BAJA_PERDIDA", label: "Baja por Pérdida" },
              { value: "BAJA_DETERIORO", label: "Baja por Deterioro" },
            ]}
          />

          <Button
            icon={<ReloadOutlined />}
            onClick={() => historialQuery.refetch()}
            loading={historialQuery.isFetching}
            title="Refrescar bitácora"
          />

          <Button
            type="primary"
            icon={<FileExcelOutlined />}
            onClick={exportarHistorialExcel}
            loading={descargandoExcel}
          >
            Exportar Auditoría
          </Button>
        </Space>
      </div>

      <ResponsiveTable
        dataSource={logs}
        loading={historialQuery.isFetching}
        rowKey="id"
        pagination={paginationConfig}
        size="middle"
      >
        <Table.Column
          dataIndex="fecha_hora"
          title="Fecha y Hora"
          width={200}
          minWidth={120}
          align="center"
          render={(fecha) => formatearFecha(fecha, true)}
        />

        <Table.Column
          dataIndex="tipo_accion"
          title="Acción"
          width={200}
          minWidth={120}
          align="center"
          render={(accion) => {
            const info = MAPA_ACCION[accion] || {
              color: "default",
              texto: accion,
            };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />

        <Table.Column
          dataIndex="insumo_nombre"
          title="Insumo / Serie"
          width={500}
          minWidth={300}
          render={(nombre, record: HistorialLog) => (
            <div>
              <strong>
                {record.cantidad}x {nombre}
              </strong>
              {record.numero_serie && (
                <div style={{ fontSize: 12, color: "#1677ff" }}>
                  SN: {record.numero_serie}
                </div>
              )}
            </div>
          )}
        />

        <Table.Column
          title="Involucrados"
          width={250}
          minWidth={180}
          render={(_, record: HistorialLog) => (
            <div style={{ fontSize: 12 }}>
              {record.usuario_origen_nombre && (
                <div>
                  <Text type="secondary">Origen:</Text>{" "}
                  <strong>{record.usuario_origen_nombre}</strong>
                </div>
              )}
              {record.usuario_destino_nombre && (
                <div>
                  <Text type="secondary">Destino:</Text>{" "}
                  <strong>{record.usuario_destino_nombre}</strong>
                </div>
              )}
              <div>
                <Text type="secondary">Validó:</Text>{" "}
                {record.almacenista_nombre}
              </div>
            </div>
          )}
        />

        <Table.Column
          dataIndex="detalle"
          title="Detalle / Observaciones"
          width={300}
          minWidth={180}
          render={(det) => <Text style={{ fontSize: 12 }}>{det || "—"}</Text>}
        />

        <Table.Column
          dataIndex="tokens_utilizados"
          title="Firma Digital"
          width={300}
          minWidth={150}
          align="center"
          render={(tok) =>
            tok ? (
              <Text color="default">
                <Tag icon={<SafetyCertificateOutlined />} color="green" />
                {tok}
              </Text>
            ) : (
              "—"
            )
          }
        />
      </ResponsiveTable>
    </Card>
  );
}
