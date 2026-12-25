import { useLogin } from "@refinedev/core";
import { Button, Card, Form, Input, Typography, Layout } from "antd";
import { LockOutlined, UserOutlined, ToolOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

export function Login() {
  const { mutate: login, isPending } = useLogin();

  const onFinish = (values: { username: string; password: string }) => {
    login(values);
  };

  return (
    <Layout
      style={{
        minHeight: "100vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        background: "#f0f2f5",
      }}
    >
      <Card
        style={{
          width: 400,
          borderRadius: 12,
          boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 12,
              background: "#1677ff",
              color: "#fff",  
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 24,
              marginBottom: 12,
            }}
          >
            <ToolOutlined />
          </div>
          <Title level={3} style={{ margin: 0 }}>
            Control de Herramienta
          </Title>
          <Title level={4} style={{ margin: 0 }}>
            Panel de Oficina
          </Title>
          <Text type="secondary">
            Ingresa tus credenciales para acceder al sistema
          </Text>
        </div>

        <Form layout="vertical" onFinish={onFinish} size="large">
          <Form.Item
            name="username"
            label="Usuario"
            rules={[{ required: true, message: "Ingresa tu usuario" }]}
          >
            <Input prefix={<UserOutlined />} placeholder="Nombre de usuario" />
          </Form.Item>

          <Form.Item
            name="password"
            label="Contraseña"
            rules={[{ required: true, message: "Ingresa tu contraseña" }]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="••••••••" />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0, marginTop: 8 }}>
            <Button type="primary" htmlType="submit" block loading={isPending}>
              Iniciar Sesión
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </Layout>
  );
}