import React, { useEffect } from "react";
import { Form, Input, InputNumber, Select, Row, Col, App } from "antd";
import { useCreate, useUpdate } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import type {
  Insumo,
  CategoriaInsumo,
  TipoControl,
} from "../../../types/models";

interface ModalInsumoFormProps {
  open: boolean;
  insumoEditando: Insumo | null;
  onClose: () => void;
}

interface InsumoFormValues {
  nombre: string;
  descripcion?: string;
  categoria: CategoriaInsumo;
  tipo_control: TipoControl;
  precio_referencia: number;
  stock_minimo: number;
  activo: boolean;
}

export const ModalInsumoForm: React.FC<ModalInsumoFormProps> = ({
  open,
  insumoEditando,
  onClose,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm<InsumoFormValues>();
  const { mutate: crearInsumo, isPending: creando } = useCreate();
  const { mutate: actualizarInsumo, isPending: actualizando } = useUpdate();

  useEffect(() => {
    if (!open) return;
    form.resetFields();

    if (insumoEditando) {
      form.setFieldsValue({
        nombre: insumoEditando.nombre,
        descripcion: insumoEditando.descripcion,
        categoria: insumoEditando.categoria,
        tipo_control: insumoEditando.tipo_control,
        precio_referencia: Number(insumoEditando.precio_referencia),
        stock_minimo: insumoEditando.stock_minimo,
        activo: insumoEditando.activo,
      });
    } else {
      form.setFieldsValue({
        categoria: "CONSUMIBLE",
        tipo_control: "CANTIDAD",
        precio_referencia: 0,
        stock_minimo: 5,
        activo: true,
      });
    }
  }, [open, insumoEditando, form]);

  const handleFinish = (values: InsumoFormValues) => {
    if (insumoEditando) {
      actualizarInsumo(
        { resource: "oficina/insumos", id: insumoEditando.id, values },
        {
          onSuccess: () => {
            message.success("Insumo actualizado correctamente");
            onClose();
          },
          onError: (err) =>
            message.error(err.message || "Error al actualizar insumo"),
        },
      );
    } else {
      crearInsumo(
        { resource: "oficina/insumos", values },
        {
          onSuccess: () => {
            message.success("Insumo registrado en el catálogo");
            onClose();
          },
          onError: (err) =>
            message.error(err.message || "Error al registrar insumo"),
        },
      );
    }
  };

  return (
    <DraggableModal
      title={insumoEditando ? "Editar Insumo" : "Nuevo Insumo en Catálogo"}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={creando || actualizando}
      okText="Guardar"
      cancelText="Cancelar"
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Form.Item
          name="nombre"
          label="Nombre del Insumo o Herramienta"
          rules={[{ required: true, message: "Escribe el nombre" }]}
        >
          <Input placeholder="Ej. Taladro Percutor Makita 1/2" />
        </Form.Item>

        <Form.Item name="descripcion" label="Descripción (Opcional)">
          <Input.TextArea
            rows={2}
            placeholder="Especificaciones, modelo o talla..."
          />
        </Form.Item>

        {/* Reemplazo del primer Space por Row y Col */}
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="categoria"
              label="Categoría"
              rules={[{ required: true }]}
            >
              <Select
                options={[
                  {
                    value: "EQUIPO DE SEGURIDAD",
                    label: "Equipo de Seguridad",
                  },
                  {
                    value: "HERRAMIENTA MENOR",
                    label: "Herramienta Eléctrica / Manual",
                  },
                  { value: "CONSUMIBLE", label: "Consumible" },
                ]}
              />
            </Form.Item>
          </Col>

          <Col xs={24} sm={12}>
            <Form.Item
              name="tipo_control"
              label="Tipo de Control"
              rules={[{ required: true }]}
            >
              <Select
                disabled={Boolean(insumoEditando)}
                options={[
                  { value: "CANTIDAD", label: "Por Cantidad (Volumen)" },
                  { value: "SERIE", label: "Por Número de Serie" },
                ]}
              />
            </Form.Item>
          </Col>
        </Row>

        {/* También aplicamos Row y Col al segundo par de campos para mantener la consistencia */}
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="precio_referencia"
              label="Precio de Referencia (MXN)"
              rules={[{ required: true }]}
            >
              <InputNumber
                min={0}
                step={10}
                style={{ width: "100%" }}
                prefix="$"
              />
            </Form.Item>
          </Col>

          <Col xs={24} sm={12}>
            <Form.Item
              name="stock_minimo"
              label="Stock Mínimo de Alerta"
              rules={[{ required: true }]}
            >
              <InputNumber min={0} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </DraggableModal>
  );
};
