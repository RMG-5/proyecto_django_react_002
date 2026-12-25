import React, { useEffect } from "react";
import { Form, Input, App } from "antd";
import { useCustomMutation } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import type { OrdenOficina } from "../../../types/models";

interface ModalRechazoOrdenProps {
  open: boolean;
  orden: OrdenOficina | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const ModalRechazoOrden: React.FC<ModalRechazoOrdenProps> = ({
  open,
  orden,
  onClose,
  onSuccess,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ motivo_rechazo: string }>();
  const { mutate, isPending } = useCustomMutation();

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  const handleFinish = (values: { motivo_rechazo: string }) => {
    if (!orden) return;

    mutate(
      {
        url: `/oficina/ordenes/${orden.id}/rechazar`,
        method: "post",
        values: { motivo_rechazo: values.motivo_rechazo },
      },
      {
        onSuccess: () => {
          message.info(`Orden #${orden.id} rechazada`);
          onSuccess();
          onClose();
        },
        onError: (error) => {
          message.error(error.message || "Error al rechazar la orden");
        },
      }
    );
  };

  return (
    <DraggableModal
      title={`Rechazar Solicitud #${orden?.id || ""}`}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={isPending}
      okText="Confirmar Rechazo"
      okButtonProps={{ danger: true }}
      cancelText="Cancelar"
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Form.Item
          name="motivo_rechazo"
          label="Motivo del rechazo (Visible para el trabajador)"
          rules={[{ required: true, message: "Indica el motivo del rechazo" }]}
        >
          <Input.TextArea
            rows={3}
            placeholder="Ej. El trabajador ya cuenta con este equipo asignado..."
          />
        </Form.Item>
      </Form>
    </DraggableModal>
  );
};
