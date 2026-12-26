import React, { useEffect } from "react";
import { Form, Input, Typography, App } from "antd";
import { useCustomMutation } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import { formatearMoneda } from "../../../utils/formatters";
import type { AdeudoOficina } from "../../../types/models";

const { Text } = Typography;

interface ModalSaldarAdeudoProps {
  adeudo: AdeudoOficina | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const ModalSaldarAdeudo: React.FC<ModalSaldarAdeudoProps> = ({
  adeudo,
  onClose,
  onSuccess,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ observaciones: string }>();
  const { mutate: saldarMutate, isPending } = useCustomMutation();

  const handleFinish = (values: { observaciones: string }) => {
    if (!adeudo) return;
    saldarMutate(
      {
        url: `/oficina/adeudos/${adeudo.id}/saldar`,
        method: "post",
        values: { observaciones: values.observaciones || "Pagado en oficina" },
      },
      {
        onSuccess: () => {
          message.success("Adeudo saldado. La alerta roja del trabajador se ha limpiado.");
          onSuccess();
          onClose();
        },
        onError: (err) => message.error(err.message || "Error al registrar el pago"),
      }
    );
  };

  return (
    <DraggableModal
      title={`Liquidar Adeudo #${adeudo?.id || ""}`}
      open={Boolean(adeudo)}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={isPending}
      okText="Confirmar Pago y Limpiar Alerta"
      cancelText="Cancelar"
      destroyOnClose
    >
      <div style={{ marginBottom: 16 }}>
        <Text>Herramienta: <strong>{adeudo?.insumo_nombre}</strong></Text>
        <br />
        <Text>
          Monto a saldar:{" "}
          <strong style={{ color: "#cf1322" }}>
            {formatearMoneda(adeudo?.costo_herramienta)} MXN
          </strong>
        </Text>
      </div>

      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Form.Item
          name="observaciones"
          label="Comprobante / Forma de Liquidación"
          rules={[{ required: true, message: "Escribe una referencia de pago" }]}
        >
          {/* Se agrega un placeholder para guiar al usuario sobre qué escribir en el campo de observaciones */}
          <Input.TextArea
            rows={3}
            placeholder="Ej. Descuento aplicado en nómina quincena 12. / Insumo condonado por acuerdo con el trabajador."
          />
        </Form.Item>
      </Form>
    </DraggableModal>
  );
};
