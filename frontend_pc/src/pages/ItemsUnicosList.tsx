import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useCreate, useUpdate, useList } from "@refinedev/core";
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
  Typography,
  Card,
  DatePicker,
  App,
} from "antd";
import {
  BarcodeOutlined,
  EditOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import type { Insumo } from "./InsumosList";

const { Title } = Typography;

export interface ItemUnico {
  id: number;
  insumo_id: number;
  insumo_nombre: string;
  numero_serie: string;
  estado_fisico: "NUEVO" | "BUENO" | "DESGASTADO" | "DANADO";
  estatus_ubicacion:
    | "EN_ALMACEN"
    | "ASIGNADO"
    | "EN_REPARACION"
    | "BAJA_DETERIORO"
    | "BAJA_PERDIDA";
  fecha_compra: string | null;
  costo_compra: string | number | null;
}

export function ItemsUnicosList() {
  const { message } = App.useApp();

  // 1. Tabla principal conectada a GET /api/oficina/items-unicos
  const { tableProps } = useTable<ItemUnico>({
    resource: "oficina/items-unicos",
    syncWithLocation: false,
  });

  // 2. Cargar solo insumos cuyo tipo_control sea "SERIE"
  const { query: insumosQuery } = useList<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
  });
  const insumosSeriados = (insumosQuery.data?.data || []).filter(
    (ins) => ins.tipo_control === "SERIE",
  );

  // 3. Mutaciones de Refine
  const { mutate: registrarSerie, isPending: creando } = useCreate();
  const { mutate: actualizarSerie, isPending: actualizando } = useUpdate();

  // Filtros rápidos en pantalla
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstatus, setFiltroEstatus] = useState<string | null>(null);

  // Modal Alta de Número de Serie
  const [modalCrearOpen, setModalCrearOpen] = useState(false);
  const [formCrear] = Form.useForm();

  // Modal Edición de Estado / Ubicación
  const [modalEditarOpen, setModalEditarOpen] = useState(false);
  const [itemEditando, setItemEditando] = useState<ItemUnico | null>(null);
  const [formEditar] = Form.useForm();

  const [pageSize, setPageSize] = useState(10);

  const abrirModalCrear = () => {
    formCrear.resetFields();
    formCrear.setFieldsValue({
      estado_fisico: "NUEVO",
    });
    setModalCrearOpen(true);
  };

  const alSeleccionarInsumo = (insumoId: number) => {
    const encontrado = insumosSeriados.find((i) => i.id === insumoId);
    if (encontrado) {
      formCrear.setFieldValue(
        "costo_compra",
        Number(encontrado.precio_referencia),
      );
    }
  };

  const guardarNuevoItem = (values: any) => {
    const payload = {
      insumo_id: values.insumo_id,
      numero_serie: values.numero_serie.trim(),
      estado_fisico: values.estado_fisico,
      fecha_compra: values.fecha_compra
        ? values.fecha_compra.format("YYYY-MM-DD")
        : null,
      costo_compra: values.costo_compra ?? null,
    };

    registrarSerie(
      {
        resource: "oficina/items-unicos",
        values: payload,
      },
      {
        onSuccess: () => {
          message.success(
            `Serie ${payload.numero_serie} registrada en almacén`,
          );
          setModalCrearOpen(false);
        },
        onError: (error: any) => {
          message.error(
            error?.response?.data?.detail ||
              "Error al registrar número de serie",
          );
        },
      },
    );
  };

  const abrirModalEditar = (record: ItemUnico) => {
    setItemEditando(record);
    formEditar.setFieldsValue({
      estado_fisico: record.estado_fisico,
      estatus_ubicacion: record.estatus_ubicacion,
      costo_compra: record.costo_compra
        ? Number(record.costo_compra)
        : undefined,
    });
    setModalEditarOpen(true);
  };

  const guardarEdicionItem = (values: any) => {
    if (!itemEditando) return;

    actualizarSerie(
      {
        resource: "oficina/items-unicos",
        id: itemEditando.id,
        values,
      },
      {
        onSuccess: () => {
          message.success("Estado del activo actualizado");
          setModalEditarOpen(false);
        },
      },
    );
  };

  // Aplicar filtros combinados de búsqueda y estatus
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
      {/* CABECERA Y FILTROS */}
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
            onClick={abrirModalCrear}
          >
            Registrar Serie
          </Button>
        </Space>
      </div>

      {/* TABLA DE ÍTEMS ÚNICOS */}
      <Table
        {...tableProps}
        dataSource={datosFiltrados}
        rowKey="id"
        pagination={{
          pageSize,
          showSizeChanger: true,
          pageSizeOptions: ["10", "20", "50"],
          onShowSizeChange: (_, size) => setPageSize(size),
        }}
      >
        <Table.Column
          dataIndex="numero_serie"
          title="Número de Serie"
          render={(sn) => (
            <Tag color="geekblue">
              <strong>{sn}</strong>
            </Tag>
          )}
        />
        <Table.Column dataIndex="insumo_nombre" title="Herramienta / Equipo" />
        <Table.Column
          dataIndex="estado_fisico"
          title="Estado Físico"
          render={(est) => {
            const mapa: Record<string, { color: string; texto: string }> = {
              NUEVO: { color: "green", texto: "Nuevo" },
              BUENO: { color: "blue", texto: "Usado - Buen Estado" },
              DESGASTADO: { color: "orange", texto: "Desgastado" },
              DANADO: { color: "red", texto: "Dañado / Inservible" },
            };
            const info = mapa[est] || { color: "default", texto: est };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />
        <Table.Column
          dataIndex="estatus_ubicacion"
          title="Ubicación Actual"
          render={(ubi) => {
            const mapa: Record<string, { color: string; texto: string }> = {
              EN_ALMACEN: { color: "success", texto: "En Almacén" },
              ASIGNADO: { color: "processing", texto: "Asignado" },
              EN_REPARACION: { color: "warning", texto: "En Reparación" },
              BAJA_DETERIORO: { color: "error", texto: "Baja por Deterioro" },
              BAJA_PERDIDA: { color: "volcano", texto: "Baja por Pérdida" },
            };
            const info = mapa[ubi] || { color: "default", texto: ubi };
            return <Tag color={info.color}>{info.texto}</Tag>;
          }}
        />
        <Table.Column
          dataIndex="costo_compra"
          title="Costo Compra"
          align="right"
          render={(val) =>
            val
              ? `$${Number(val).toLocaleString("es-MX", {
                  minimumFractionDigits: 2,
                })}`
              : "—"
          }
        />
        <Table.Column
          dataIndex="fecha_compra"
          title="Fecha Compra"
          render={(f) => f || "—"}
        />
        <Table.Column
          title="Acciones"
          align="center"
          width={110}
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
              onClick={() => abrirModalEditar(record)}
            >
              Estado
            </Button>
          )}
        />
      </Table>

      {/* =========================================================
          MODAL 1: REGISTRAR NUEVA HERRAMIENTA SERIADA
          ========================================================= */}
      <Modal
        title="Registrar Nuevo Activo con Número de Serie"
        open={modalCrearOpen}
        onCancel={() => setModalCrearOpen(false)}
        onOk={() => formCrear.submit()}
        confirmLoading={creando}
        okText="Registrar en Almacén"
        cancelText="Cancelar"
        destroyOnClose
      >
        <Form form={formCrear} layout="vertical" onFinish={guardarNuevoItem}>
          <Form.Item
            name="insumo_id"
            label="Herramienta del Catálogo (Solo control por Serie)"
            rules={[{ required: true, message: "Selecciona una herramienta" }]}
          >
            <Select
              showSearch
              placeholder="Selecciona la herramienta..."
              optionFilterProp="label"
              onChange={alSeleccionarInsumo}
              options={insumosSeriados.map((ins) => ({
                value: ins.id,
                label: ins.nombre,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="numero_serie"
            label="Número de Serie Único (SN)"
            rules={[
              {
                required: true,
                message: "Ingresa o escanea el número de serie",
              },
            ]}
          >
            <Input placeholder="Ej. MAK-99812-MX" />
          </Form.Item>

          <Space style={{ display: "flex" }} size="middle">
            <Form.Item
              name="estado_fisico"
              label="Estado Inicial"
              style={{ flex: 1 }}
            >
              <Select
                options={[
                  { value: "NUEVO", label: "Nuevo" },
                  { value: "BUENO", label: "Usado - Buen Estado" },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="costo_compra"
              label="Costo Real de Compra (MXN)"
              style={{ flex: 1 }}
            >
              <InputNumber
                min={0}
                step={50}
                style={{ width: "100%" }}
                prefix="$"
              />
            </Form.Item>
          </Space>

          <Form.Item name="fecha_compra" label="Fecha de Compra / Factura">
            <DatePicker style={{ width: "100%" }} format="YYYY-MM-DD" />
          </Form.Item>
        </Form>
      </Modal>

      {/* =========================================================
          MODAL 2: ACTUALIZAR ESTADO FÍSICO O ENVIAR A REPARACIÓN
          ========================================================= */}
      <Modal
        title={`Actualizar Activo: ${itemEditando?.numero_serie || ""}`}
        open={modalEditarOpen}
        onCancel={() => setModalEditarOpen(false)}
        onOk={() => formEditar.submit()}
        confirmLoading={actualizando}
        okText="Guardar Cambios"
        cancelText="Cancelar"
        destroyOnClose
      >
        <Form form={formEditar} layout="vertical" onFinish={guardarEdicionItem}>
          <Form.Item name="estado_fisico" label="Estado Físico">
            <Select
              options={[
                { value: "NUEVO", label: "Nuevo" },
                { value: "BUENO", label: "Usado - Buen Estado" },
                { value: "DESGASTADO", label: "Desgastado" },
                { value: "DANADO", label: "Dañado / Inservible" },
              ]}
            />
          </Form.Item>

          <Form.Item name="estatus_ubicacion" label="Estatus de Ubicación">
            <Select
              options={[
                { value: "EN_ALMACEN", label: "En Almacén (Disponible)" },
                { value: "EN_REPARACION", label: "En Reparación (Taller)" },
                { value: "BAJA_DETERIORO", label: "Baja por Deterioro" },
              ]}
            />
          </Form.Item>

          <Form.Item name="costo_compra" label="Costo de Compra (MXN)">
            <InputNumber
              min={0}
              step={50}
              style={{ width: "100%" }}
              prefix="$"
            />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}
