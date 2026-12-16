import { useCallback, useEffect, useState } from "react";
import { useList } from "@refinedev/core";
import { Table, Button, Space, Tag, Select, Typography, Card, App } from "antd";
import {
  FileExcelOutlined,
  ReloadOutlined,
  KeyOutlined,
} from "@ant-design/icons";
import api from "../api/axios";
import type { Insumo } from "./InsumosList";
import type { UsuarioAdmin } from "./UsuariosList";

const { Title, Text } = Typography;

export interface HistorialLog {
  id: number;
  fecha_hora: string;
  tipo_accion:
    | "ENTREGA"
    | "DEVOLUCION"
    | "TRASPASO"
    | "REEMPLAZO_ROTURA"
    | "BAJA_PERDIDA"
    | "BAJA_DETERIORO";
  insumo_nombre: string;
  numero_serie: string | null;
  cantidad: number;
  almacenista_nombre: string;
  usuario_origen_nombre: string | null;
  usuario_destino_nombre: string | null;
  detalle: string;
  tokens_utilizados: string;
}

export function HistorialList() {
  const { message } = App.useApp();

  const [logs, setLogs] = useState<HistorialLog[]>([]);
  const [cargando, setCargando] = useState(true);
  const [descargandoExcel, setDescargandoExcel] = useState(false);

  // Filtros conectados a los parámetros de GET /api/oficina/historial
  const [filtroTrabajador, setFiltroTrabajador] = useState<number | null>(null);
  const [filtroInsumo, setFiltroInsumo] = useState<number | null>(null);
  const [filtroAccion, setFiltroAccion] = useState<string | null>(null);

  const [pageSize, setPageSize] = useState(10);

  // Catálogos para los selectores de filtro
  const { query: usuariosQuery } = useList<UsuarioAdmin>({
    resource: "oficina/usuarios",
    pagination: { mode: "off" },
  });
  const listaUsuarios = usuariosQuery.data?.data || [];

  const { query: insumosQuery } = useList<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
  });
  const listaInsumos = insumosQuery.data?.data || [];

  const cargarHistorial = useCallback(async () => {
    setCargando(true);
    try {
      const params: Record<string, any> = {};
      if (filtroTrabajador) params.trabajador_id = filtroTrabajador;
      if (filtroInsumo) params.insumo_id = filtroInsumo;
      if (filtroAccion) params.tipo_accion = filtroAccion;

      const { data } = await api.get<HistorialLog[]>("/oficina/historial", {
        params,
      });
      setLogs(data);
    } catch {
      message.error("No se pudo cargar la bitácora de auditoría");
    } finally {
      setCargando(false);
    }
  }, [filtroTrabajador, filtroInsumo, filtroAccion, message]);

  useEffect(() => {
    cargarHistorial();
  }, [cargarHistorial]);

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
      {/* CABECERA Y FILTROS DE AUDITORÍA */}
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
            onClick={cargarHistorial}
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

      {/* TABLA INMUTABLE DE MOVIMIENTOS */}
      <Table
        dataSource={logs}
        loading={cargando}
        rowKey="id"
        pagination={{
          pageSize,
          showSizeChanger: true,
          pageSizeOptions: ["10", "20", "50"],
          onShowSizeChange: (_, size) => setPageSize(size),
        }}
        size="middle"
      >
        <Table.Column
          dataIndex="fecha_hora"
          title="Fecha y Hora"
          width={165}
          render={(fecha) =>
            new Date(fecha).toLocaleString("es-MX", {
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            })
          }
        />

        <Table.Column
          dataIndex="tipo_accion"
          title="Acción"
          width={165}
          render={(accion) => {
            const mapa: Record<string, { color: string; texto: string }> = {
              ENTREGA: { color: "blue", texto: "Entrega" },
              DEVOLUCION: { color: "cyan", texto: "Devolución" },
              TRASPASO: { color: "purple", texto: "Traspaso" },
              REEMPLAZO_ROTURA: { color: "volcano", texto: "Reemplazo Rotura" },
              BAJA_PERDIDA: { color: "red", texto: "Baja por Pérdida" },
              BAJA_DETERIORO: { color: "orange", texto: "Baja Deterioro" },
            };
            const info = mapa[accion] || { color: "default", texto: accion };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />

        <Table.Column
          dataIndex="insumo_nombre"
          title="Insumo / Serie"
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
          render={(det) => <Text style={{ fontSize: 12 }}>{det || "—"}</Text>}
        />

        <Table.Column
          dataIndex="tokens_utilizados"
          title="Firma Digital"
          width={145}
          render={(tok) =>
            tok ? (
              <Tag icon={<KeyOutlined />} color="default">
                {tok}
              </Tag>
            ) : (
              "—"
            )
          }
        />
      </Table>
    </Card>
  );
}
