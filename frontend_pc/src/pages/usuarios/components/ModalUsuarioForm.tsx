import React, { useEffect } from "react";
import { Form, Input, Select, Row, Col, App } from "antd";
import { useCreate, useUpdate } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import {
  formatearTelefonoInput,
  limpiarTelefonoParaBackend,
} from "../../../utils/formatters";
import type { UsuarioAdmin, RolUsuario } from "../../../types/models";

interface ModalUsuarioFormProps {
  open: boolean;
  usuarioEditando: UsuarioAdmin | null;
  onClose: () => void;
}

interface UsuarioFormValues {
  username: string;
  numero_empleado: string;
  first_name?: string;
  last_name?: string;
  rol: RolUsuario;
  telefono?: string;
  email?: string;
  password?: string;
}

export const ModalUsuarioForm: React.FC<ModalUsuarioFormProps> = ({
  open,
  usuarioEditando,
  onClose,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm<UsuarioFormValues>();
  const { mutate: crearUsuario, isPending: creando } = useCreate();
  const { mutate: actualizarUsuario, isPending: actualizando } = useUpdate();

  useEffect(() => {
    if (!open) return;
    form.resetFields();

    if (usuarioEditando) {
      form.setFieldsValue({
        username: usuarioEditando.username,
        first_name: usuarioEditando.first_name,
        last_name: usuarioEditando.last_name,
        email: usuarioEditando.email,
        rol: usuarioEditando.rol,
        telefono: usuarioEditando.telefono
          ? formatearTelefonoInput(usuarioEditando.telefono)
          : "",
        numero_empleado: usuarioEditando.numero_empleado || "",
        password: "",
      });
    } else {
      form.setFieldsValue({ rol: "TRABAJADOR" });
    }
  }, [open, usuarioEditando, form]);

  const handleFinish = (values: UsuarioFormValues) => {
    // Siempre enviamos los 10 dígitos limpios al backend
    const telefonoLimpio = limpiarTelefonoParaBackend(values.telefono);

    if (usuarioEditando) {
      const payload: Record<string, unknown> = {
        first_name: values.first_name || "",
        last_name: values.last_name || "",
        email: values.email || "",
        rol: values.rol,
        telefono: telefonoLimpio,
        numero_empleado: values.numero_empleado || null,
      };
      if (values.password?.trim()) {
        payload.password = values.password.trim();
      }

      actualizarUsuario(
        {
          resource: "oficina/usuarios",
          id: usuarioEditando.id,
          values: payload,
        },
        {
          onSuccess: () => {
            message.success("Datos del empleado actualizados");
            onClose();
          },
          onError: (err) =>
            message.error(err.message || "Error al actualizar usuario"),
        },
      );
    } else {
      crearUsuario(
        {
          resource: "oficina/usuarios",
          values: {
            username: values.username.trim(),
            password: values.password,
            first_name: values.first_name || "",
            last_name: values.last_name || "",
            email: values.email || "",
            rol: values.rol,
            telefono: telefonoLimpio,
            numero_empleado: values.numero_empleado || null,
          },
        },
        {
          onSuccess: () => {
            message.success("Empleado registrado correctamente");
            onClose();
          },
          onError: (err) =>
            message.error(err.message || "Error al crear usuario"),
        },
      );
    }
  };

  return (
    <DraggableModal
      title={
        usuarioEditando
          ? `Editar Empleado: ${usuarioEditando.username}`
          : "Registrar Nuevo Empleado"
      }
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={creando || actualizando}
      okText="Guardar"
      cancelText="Cancelar"
      destroyOnClose
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        autoComplete="off"
      >
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="username"
              label="Usuario de Acceso"
              rules={[
                { required: true, message: "Escribe un nombre de usuario" },
                {
                  pattern: /^[\w.@+-]+$/,
                  message: "Sin espacios ni caracteres especiales",
                },
              ]}
            >
              <Input
                disabled={Boolean(usuarioEditando)}
                placeholder="Ej. kevin_garcia"
              />
            </Form.Item>
          </Col>

          <Col xs={24} sm={12}>
            <Form.Item
              name="numero_empleado"
              label="No. Empleado"
              rules={[{ required: true, message: "Requerido" }]}
            >
              <Input placeholder="Ej. EMP-042" />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name="first_name" label="Nombre(s)">
              <Input placeholder="Kevin" />
            </Form.Item>
          </Col>

          <Col xs={24} sm={12}>
            <Form.Item name="last_name" label="Apellidos">
              <Input placeholder="García Robles" />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="rol"
              label="Rol en el Sistema"
              rules={[{ required: true }]}
            >
              <Select
                options={[
                  { value: "TRABAJADOR", label: "Trabajador (Campo)" },
                  { value: "ALMACENISTA", label: "Almacenista (Campo)" },
                  { value: "ADMINISTRADOR", label: "Administrador (Oficina)" },
                ]}
              />
            </Form.Item>
          </Col>

          <Col xs={24} sm={12}>
            <Form.Item
              name="telefono"
              label="Teléfono (10 dígitos)"
              rules={[
                {
                  pattern: /^(\d{3}-\d{3}-\d{4})?$/,
                  message: "Formato: 443-123-4567",
                },
              ]}
            >
              <Input
                addonBefore="+52"
                placeholder="443-170-6207"
                maxLength={12}
                onChange={(e) =>
                  form.setFieldValue(
                    "telefono",
                    formatearTelefonoInput(e.target.value),
                  )
                }
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="email" label="Correo Electrónico (Opcional)">
          <Input type="email" placeholder="empleado@empresa.com" />
        </Form.Item>

        <Form.Item
          name="password"
          label={
            usuarioEditando
              ? "Nueva Contraseña (opcional)"
              : "Contraseña Inicial (mín. 8 caracteres)"
          }
          rules={
            usuarioEditando
              ? [{ min: 8, message: "Mínimo 8 caracteres" }]
              : [
                  { required: true, message: "Asigna una contraseña" },
                  { min: 8, message: "Mínimo 8 caracteres" },
                ]
          }
        >
          <Input.Password autoComplete="new-password" placeholder="••••••••" />
        </Form.Item>
      </Form>
    </DraggableModal>
  );
};
