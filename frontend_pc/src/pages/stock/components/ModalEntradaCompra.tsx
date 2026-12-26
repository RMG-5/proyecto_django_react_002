import React, { useEffect } from "react";
import { Form, InputNumber, Select, DatePicker, Row, Col, App } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useCustomMutation, useInvalidate } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import type { Insumo } from "../../../types/models";

interface ModalEntradaCompraProps {
  open: boolean;
  consumibles: Insumo[];
  insumoPreseleccionado: Insumo | null;
  onClose: () => void;
}

interface EntradaCompraFormValues {
  insumo_id: number;
  cantidad_sumar: number;
  precio_ultima_compra?: number;
  fecha_ultima_compra?: Dayjs;
}

const obtenerPrecioSugerido = (insumo: Insumo): number => {
  const ultimoPrecio = Number(insumo.precio_ultima_compra);
  return ultimoPrecio > 0 ? ultimoPrecio : Number(insumo.precio_referencia);
};

export const ModalEntradaCompra: React.FC<ModalEntradaCompraProps> = ({
  open,
  consumibles,
  insumoPreseleccionado,
  onClose,
}) => {
  const { message } = App.useApp();
  const invalidate = useInvalidate();
  const [form] = Form.useForm<EntradaCompraFormValues>();
  const { mutate: registrarEntrada, isPending } = useCustomMutation();

  useEffect(() => {
    if (!open) return;
    form.resetFields();

    if (insumoPreseleccionado) {
      form.setFieldsValue({
        insumo_id: insumoPreseleccionado.id,
        cantidad_sumar: 1,
        precio_ultima_compra: obtenerPrecioSugerido(insumoPreseleccionado),
        fecha_ultima_compra: dayjs(),
      });
    } else {
      form.setFieldsValue({
        cantidad_sumar: 1,
        fecha_ultima_compra: dayjs(),
      });
    }
  }, [open, insumoPreseleccionado, form]);

  const alElegirConsumible = (insumoId: number) => {
    const encontrado = consumibles.find((c) => c.id === insumoId);
    if (encontrado) {
      form.setFieldValue("precio_ultima_compra", obtenerPrecioSugerido(encontrado));
    }
  };

  const handleFinish = (values: EntradaCompraFormValues) => {
    registrarEntrada(
      {
        url: "/oficina/consumibles/entrada",
        method: "post",
        values: {
          insumo_id: values.insumo_id,
          cantidad_sumar: values.cantidad_sumar,
          fecha_ultima_compra: values.fecha_ultima_compra
            ? values.fecha_ultima_compra.format("YYYY-MM-DD")
            : null,
          precio_ultima_compra: values.precio_ultima_compra,
        },
      },
      {
        onSuccess: () => {
          message.success("Stock actualizado correctamente");
          invalidate({ resource: "oficina/insumos", invalidates: ["list"] });
          onClose();
        },
        onError: (err) => {
          message.error(err.message || "Error al registrar compra");
        },
      }
    );
  };

  return (
    <DraggableModal
      title="Registrar Entrada / Compra de Consumible"
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={isPending}
      okText="Sumar al Almacén"
      cancelText="Cancelar"
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Form.Item
          name="insumo_id"
          label="Consumible del Catálogo"
          rules={[{ required: true, message: "Selecciona un insumo" }]}
        >
          <Select
            showSearch
            placeholder="Selecciona un insumo..."
            optionFilterProp="label"
            onChange={alElegirConsumible}
            options={consumibles.map((c) => ({
              value: c.id,
              label: `${c.nombre} (Actual: ${c.stock_actual})`,
            }))}
          />
        </Form.Item>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="cantidad_sumar"
              label="Cantidad que ingresa"
              rules={[{ required: true, message: "Indica la cantidad" }]}
            >
              <InputNumber min={1} style={{ width: "100%" }} />
            </Form.Item>
          </Col>

          <Col xs={24} sm={12}>
            <Form.Item name="precio_ultima_compra" label="Precio Unitario (MXN)">
              <InputNumber min={0} step={5} style={{ width: "100%" }} prefix="$" />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="fecha_ultima_compra" label="Fecha de Compra">
          <DatePicker style={{ width: "100%" }} format="YYYY-MM-DD" />
        </Form.Item>
      </Form>
    </DraggableModal>
  );
};
