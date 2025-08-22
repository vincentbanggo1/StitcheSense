import { createBrowserRouter } from "react-router";
import Home from "./pages/Home";
import About from "./pages/About";
import Login from "./pages/Login";
import SignUp from "./pages/SignUp";
import Gowns from "./pages/gowns";
import WeddingGowns from "./pages/gowns/weddinggowns/WeddingGowns";
import WeddingGownDetails from "./pages/gowns/weddinggowns/WeddingGownDetails";
import DebutGowns from "./pages/gowns/debuggowns/DebutGowns";
import DebutGownDetails from "./pages/gowns/debuggowns/DebutGownDetails";
import ModernGowns from "./pages/gowns/moderngowns/ModernGowns";
import ModernGownDetails from "./pages/gowns/moderngowns/ModernGownDetails";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminProductManager from "./pages/admin/AdminProductManager";
import ContentManager from "./pages/admin/ContentManager";
import AIBodyMeasurement from "./pages/AIBodyMeasurement";
import ARGownFitting from "./pages/ARGownFitting";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <Home />,
  },
  {
    path: "/about",
    element: <About />,
  },
  {
    path: "/login",
    element: <Login />,
  },
  {
    path: "/signup",
    element: <SignUp />,
  },
  {
    path: "/gowns",
    element: <Gowns />,
  },

  {
    path: "/gowns/wedding",
    element: <WeddingGowns />,
  },
  {
    path: "/gowns/wedding/:id",
    element: <WeddingGownDetails />,
  },
  {
    path: "/gowns/debut",
    element: <DebutGowns />,
  },
  {
    path: "/gowns/debut/:id",
    element: <DebutGownDetails />,
  },
  {
    path: "/gowns/modern",
    element: <ModernGowns />,
  },
  {
    path: "/gowns/modern/:id",
    element: <ModernGownDetails />,
  },
  {
    path: "/admin",
    element: <AdminDashboard />,
  },
  {
    path: "/admin/products",
    element: <AdminProductManager />,
  },
  {
    path: "/admin/content",
    element: <ContentManager />,
  },
  {
    path: "/ai-measurement",
    element: <AIBodyMeasurement />,
  },
  {
    path: "/ar-gown-fitting",
    element: <ARGownFitting />,
  },
]);
