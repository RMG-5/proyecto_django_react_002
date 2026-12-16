import { Authenticated, Refine } from "@refinedev/core";
import {
  ThemedLayout,
  ThemedTitle,
  useNotificationProvider,
  ErrorComponent,
} from "@refinedev/antd";
import routerProvider, {
  CatchAllNavigate,
  NavigateToResource,
} from "@refinedev/react-router";
import { BrowserRouter, Outlet, Route, Routes } from "react-router";
import { App as AntdApp, ConfigProvider } from "antd";
import esES from "antd/locale/es_ES";
import {
  ToolOutlined,
  AppstoreOutlined,
  BarcodeOutlined,
  SwapOutlined,
  TeamOutlined,
  DollarOutlined,
  HistoryOutlined,
  InboxOutlined,
} from "@ant-design/icons";

import "@refinedev/antd/dist/reset.css";

import { ColorModeContextProvider } from "./contexts/color-mode";

import { authProvider } from "./providers/authProvider";
import { dataProvider } from "./providers/dataProvider";
import { Login } from "./pages/Login";
import { InsumosList } from "./pages/InsumosList";
import { KitsList } from "./pages/KitsList";
import { ItemsUnicosList } from "./pages/ItemsUnicosList";
import { OrdenesList } from "./pages/OrdenesList";
import { UsuariosList } from "./pages/UsuariosList";
import { AdeudosList } from "./pages/AdeudosList";
import { HistorialList } from "./pages/HistorialList";
import { StockConsumiblesList } from "./pages/StockConsumiblesList";


export default function App() {
  return (
    <BrowserRouter>
      <ConfigProvider locale={esES}>
        <AntdApp>
          <Refine
            dataProvider={dataProvider}
            authProvider={authProvider}
            routerProvider={routerProvider}
            notificationProvider={useNotificationProvider}
            resources={[
              {
                name: "oficina/insumos",
                list: "/insumos",
                meta: { label: "Catálogo de Insumos", icon: <ToolOutlined /> },
              },
              {
                name: "oficina/kits",
                list: "/kits",
                meta: { label: "Constructor de Kits", icon: <AppstoreOutlined /> },
              },
              {
                name: "oficina/stock-consumibles",
                list: "/stock-consumibles",
                meta: { label: "Stock de Insumos", icon: <InboxOutlined /> },
              },
              {
                name: "oficina/items-unicos",
                list: "/series",
                meta: { label: "Activos y Series", icon: <BarcodeOutlined /> },
              },              
              {
                name: "oficina/ordenes",
                list: "/ordenes",
                meta: { label: "Órdenes y Solicitudes", icon: <SwapOutlined /> },
              },
              {
                name: "oficina/usuarios",
                list: "/usuarios",
                meta: { label: "Personal y Roles", icon: <TeamOutlined /> },
              },
              {
                name: "oficina/adeudos",
                list: "/adeudos",
                meta: { label: "Control de Adeudos", icon: <DollarOutlined /> },
              },
              {
                name: "oficina/historial",
                list: "/historial",
                meta: { label: "Bitácora de Auditoría", icon: <HistoryOutlined /> },
              },
            ]}
            options={{
              syncWithLocation: true,
              warnWhenUnsavedChanges: true,
            }}
          >
            <Routes>
              {/* Rutas protegidas dentro del Layout Administrativo */}
              <Route
                element={
                  <Authenticated
                    key="authenticated-routes"
                    fallback={<CatchAllNavigate to="/login" />}
                  >
                    <ThemedLayout
                      Title={({ collapsed }) => (
                        <ThemedTitle
                          collapsed={collapsed}
                          text="Control Herramienta"
                          icon={<ToolOutlined />}
                        />
                      )}
                    >
                      <Outlet />
                    </ThemedLayout>
                  </Authenticated>
                }
              >
                <Route index element={<NavigateToResource resource="oficina/insumos" />} />
                <Route path="/insumos" element={<InsumosList />} />
                <Route path="/kits" element={<KitsList />} />
                <Route path="/stock-consumibles" element={<StockConsumiblesList />} />
                <Route path="/series" element={<ItemsUnicosList />} />                
                <Route path="/ordenes" element={<OrdenesList />} />
                <Route path="/usuarios" element={<UsuariosList />} />
                <Route path="/adeudos" element={<AdeudosList />} />
                <Route path="/historial" element={<HistorialList />} />
                <Route path="*" element={<ErrorComponent />} />
              </Route>

              {/* Ruta pública de Login */}
              <Route
                element={
                  <Authenticated key="auth-pages" fallback={<Outlet />}>
                    <NavigateToResource />
                  </Authenticated>
                }
              >
                <Route path="/login" element={<Login />} />
              </Route>
            </Routes>
          </Refine>
        </AntdApp>
      </ConfigProvider>
    </BrowserRouter>
  );
}
