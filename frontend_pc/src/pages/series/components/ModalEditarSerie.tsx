import React, { useEffect } from "react";
import { Form, InputNumber, Select, Row, Col, App } from "antd";
import { useUpdate } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import type {
  ItemUnico,
  EstadoFisico,
  EstatusUbicacion,
} from "../../../types/models";

interface ModalEditarSerieProps {
  item: ItemUnico | null;
  onClose: () => void;
}

interface EditarSerieFormValues {
  estado_fisico: EstadoFisico;
  estatus_ubicacion: EstatusUbicacion;
  costo_compra?: number;
}

export const ModalEditarSerie: React.FC<ModalEditarSerieProps> = ({
  item,
  onClose,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm<EditarSerieFormValues>();
  const { mutate: actualizarSerie, isPending: actualizando } = useUpdate();

  useEffect(() => {
    if (!item) return;
    form.setFieldsValue({
      estado_fisico: item.estado_fisico,
      estatus_ubicacion: item.estatus_ubicacion,
      costo_compra: item.costo_compra ? Number(item.costo_compra) : undefined,
    });
  }, [item, form]);

  const handleFinish = (values: EditarSerieFormValues) => {
    if (!item) return;

    actualizarSerie(
      { resource: "oficina/items-unicos", id: item.id, values },
      {
        onSuccess: () => {
          message.success("Estado del activo actualizado");
          onClose();
        },
        onError: (err) => {
          message.error(err.message || "Error al actualizar activo");
        },
      },
    );
  };

  return (
    <DraggableModal
      title={`Actualizar Activo: ${item?.numero_serie || ""}`}
      open={Boolean(item)}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={actualizando}
      okText="Guardar Cambios"
      cancelText="Cancelar"
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Row gutter={16}>
          <Col xs={24} sm={12}>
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
          </Col>

          <Col xs={24} sm={12}>
            <Form.Item name="estatus_ubicacion" label="Estatus de Ubicación">
              <Select
                options={[
                  { value: "EN_ALMACEN", label: "En Almacén (Disponible)" },
                  { value: "EN_REPARACION", label: "En Reparación (Taller)" },
                  { value: "BAJA_DETERIORO", label: "Baja por Deterioro" },
                ]}
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="costo_compra" label="Costo de Compra (MXN)">
          <InputNumber min={0} step={50} style={{ width: "100%" }} prefix="$" />
        </Form.Item>
      </Form>
    </DraggableModal>
  );
};
