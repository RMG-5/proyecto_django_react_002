import React, { useEffect } from "react";
import {
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Divider,
  Typography,
  Button,
  App,
} from "antd";
import { PlusOutlined, MinusCircleOutlined } from "@ant-design/icons";
import { useCreate, useUpdate, useList } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import type { Kit, Insumo } from "../../../types/models";

const { Text } = Typography;

interface ModalKitFormProps {
  open: boolean;
  kitEditando: Kit | null;
  kitsExistentes: Kit[];
  onClose: () => void;
}

export const ModalKitForm: React.FC<ModalKitFormProps> = ({
  open,
  kitEditando,
  kitsExistentes,
  onClose,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();

  const { query: insumosQuery } = useList<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
    queryOptions: { enabled: open },
  });
  const listaInsumos = (insumosQuery.data?.data || []).filter((i) => i.activo);

  const { mutate: crearKit, isPending: creando } = useCreate();
  const { mutate: actualizarKit, isPending: actualizando } = useUpdate();

  useEffect(() => {
    if (!open) return;
    form.resetFields();

    if (kitEditando) {
      form.setFieldsValue({
        nombre: kitEditando.nombre,
        descripcion: kitEditando.descripcion,
        items: kitEditando.items.map((item) => ({
          insumo_id: item.insumo_id,
          cantidad: item.cantidad,
        })),
      });
    } else {
      form.setFieldsValue({ items: [{ insumo_id: undefined, cantidad: 1 }] });
    }
  }, [open, kitEditando, form]);

  const handleFinish = (values: any) => {
    const nombreLimpio = values.nombre.trim();

    // Validación: evitar nombres duplicados (ignorando mayúsculas/minúsculas y espacios extra)
    const duplicado = kitsExistentes.some(
      (k) =>
        k.nombre.trim().toLowerCase() === nombreLimpio.toLowerCase() &&
        k.id !== kitEditando?.id,
    );
    if (duplicado) {
      message.error(
        `Ya existe un Kit llamado "${nombreLimpio}". Usa un nombre distinto.`,
      );
      return;
    }

    const itemsLimpios = (values.items || []).filter(
      (i: any) => i && i.insumo_id && i.cantidad > 0,
    );
    const totalUnidades = itemsLimpios.reduce(
      (acc: number, item: any) => acc + Number(item.cantidad),
      0,
    );

    if (itemsLimpios.length === 0 || totalUnidades < 2) {
      message.warning(
        "Un Kit debe incluir al menos 2 artículos (pueden ser 2 insumos distintos o 2 unidades).",
      );
      return;
    }

    const idsUnicos = new Set(itemsLimpios.map((i: any) => i.insumo_id));
    if (idsUnicos.size !== itemsLimpios.length) {
      message.error(
        "No repitas el mismo insumo en dos renglones; suma su cantidad en uno solo.",
      );
      return;
    }

    const payload = {
      nombre: nombreLimpio,
      descripcion: values.descripcion?.trim() || "",
      activo: true,
      items: itemsLimpios,
    };

    if (kitEditando) {
      actualizarKit(
        { resource: "oficina/kits", id: kitEditando.id, values: payload },
        {
          onSuccess: () => {
            message.success("Kit actualizado correctamente");
            onClose();
          },
          onError: (err) =>
            message.error(err.message || "Error al actualizar el Kit"),
        },
      );
    } else {
      crearKit(
        { resource: "oficina/kits", values: payload },
        {
          onSuccess: () => {
            message.success("Kit creado exitosamente");
            onClose();
          },
          onError: (err) =>
            message.error(err.message || "Error al crear el Kit"),
        },
      );
    }
  };

  return (
    <DraggableModal
      title={
        kitEditando ? `Editar Kit: ${kitEditando.nombre}` : "Crear Nuevo Kit"
      }
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={creando || actualizando}
      okText="Guardar Kit"
      cancelText="Cancelar"
      width={500}
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Form.Item
          name="nombre"
          label="Nombre del Kit"
          rules={[
            { required: true, message: "Ej. Kit Soldador, Kit Ingreso..." },
          ]}
        >
          <Input placeholder="Ej. Kit de Equipo de Seguridad" />
        </Form.Item>

        <Form.Item name="descripcion" label="Descripción (Opcional)">
          <Input placeholder="Breve descripción de uso o puesto al que aplica..." />
        </Form.Item>

        <Divider orientation="left" plain>
          <Text type="secondary">Insumos y Cantidades que incluye</Text>
        </Divider>

        <Form.List name="items">
          {(fields, { add, remove }) => (
            <>
              {fields.map(({ key, name, ...restField }) => (
                <div
                  key={key}
                  style={{
                    display: "flex",
                    gap: 8,
                    alignItems: "flex-start", 
                    marginBottom: 8,
                    width: "100%",
                  }}
                >
                  {/* Se adapta al ancho disponible y evita desbordar textos largos */}
                  <Form.Item
                    {...restField}
                    name={[name, "insumo_id"]}
                    rules={[
                      { required: true, message: "Selecciona un insumo" },
                    ]}
                    style={{ flex: 1, minWidth: 0, marginBottom: 0 }}
                  >
                    <Select
                      showSearch
                      placeholder="Seleccionar Insumo"
                      optionFilterProp="label"
                      options={listaInsumos.map((ins) => ({
                        value: ins.id,
                        label: `${ins.nombre} (${ins.tipo_control === "SERIE" ? "Serie" : "Volumen"})`,
                      }))}
                    />
                  </Form.Item>

                  {/* Ancho fijo compacto para la cantidad */}
                  <Form.Item
                    {...restField}
                    name={[name, "cantidad"]}
                    rules={[{ required: true, message: "Cant." }]}
                    style={{ width: 70, flexShrink: 0, marginBottom: 0 }}
                  >
                    <InputNumber
                      min={1}
                      max={100}
                      placeholder="Cant."
                      style={{ width: "100%" }}
                    />
                  </Form.Item>

                  {fields.length > 1 && (
                    <MinusCircleOutlined
                      onClick={() => remove(name)}
                      style={{
                        color: "#ff4d4f",
                        fontSize: 18,
                        cursor: "pointer",
                        marginTop: 7, 
                        flexShrink: 0,
                      }}
                    />
                  )}
                </div>
              ))}

              <Form.Item style={{ marginTop: 12, marginBottom: 0 }}>
                <Button
                  type="dashed"
                  onClick={() => add({ insumo_id: undefined, cantidad: 1 })}
                  block
                  icon={<PlusOutlined />}
                >
                  Agregar otro insumo al Kit
                </Button>
              </Form.Item>
            </>
          )}
        </Form.List>
      </Form>
    </DraggableModal>
  );
};
