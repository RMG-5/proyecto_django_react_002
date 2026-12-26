import React, { useEffect } from "react";
import { Form, Input, InputNumber, Select, DatePicker, Row, Col, App } from "antd";
import type { Dayjs } from "dayjs";
import { useCreate, useList } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import type { Insumo, EstadoFisico } from "../../../types/models";

interface ModalRegistrarSerieProps {
  open: boolean;
  onClose: () => void;
}

interface RegistrarSerieFormValues {
  insumo_id: number;
  numero_serie: string;
  estado_fisico: EstadoFisico;
  costo_compra?: number;
  fecha_compra?: Dayjs;
}

export const ModalRegistrarSerie: React.FC<ModalRegistrarSerieProps> = ({
  open,
  onClose,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm<RegistrarSerieFormValues>();

  const { query: insumosQuery } = useList<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
    queryOptions: { enabled: open },
  });

  const insumosSeriados = (insumosQuery.data?.data || []).filter(
    (ins) => ins.tipo_control === "SERIE" && ins.activo,
  );

  const { mutate: registrarSerie, isPending: creando } = useCreate();

  useEffect(() => {
    if (open) {
      form.resetFields();
      form.setFieldsValue({ estado_fisico: "NUEVO" });
    }
  }, [open, form]);

  const alSeleccionarInsumo = (insumoId: number) => {
    const encontrado = insumosSeriados.find((i) => i.id === insumoId);
    if (encontrado) {
      form.setFieldValue("costo_compra", Number(encontrado.precio_referencia));
    }
  };

  const handleFinish = (values: RegistrarSerieFormValues) => {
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
      { resource: "oficina/items-unicos", values: payload },
      {
        onSuccess: () => {
          message.success(
            `Serie ${payload.numero_serie} registrada en almacén`,
          );
          onClose();
        },
        onError: (error) => {
          message.error(error.message || "Error al registrar número de serie");
        },
      },
    );
  };

  return (
    <DraggableModal
      title="Registrar Nuevo Activo con Número de Serie"
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={creando}
      okText="Registrar en Almacén"
      cancelText="Cancelar"
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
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
            { required: true, message: "Ingresa o escanea el número de serie" },
          ]}
        >
          <Input placeholder="Ej. MAK-99812-MX" />
        </Form.Item>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name="estado_fisico" label="Estado Inicial">
              <Select
                options={[
                  { value: "NUEVO", label: "Nuevo" },
                  { value: "BUENO", label: "Usado - Buen Estado" },
                ]}
              />
            </Form.Item>
          </Col>

          <Col xs={24} sm={12}>
            <Form.Item name="costo_compra" label="Costo Real de Compra (MXN)">
              <InputNumber
                min={0}
                step={50}
                style={{ width: "100%" }}
                prefix="$"
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="fecha_compra" label="Fecha de Compra / Factura">
          <DatePicker style={{ width: "100%" }} format="YYYY-MM-DD" />
        </Form.Item>
      </Form>
    </DraggableModal>
  );
};
