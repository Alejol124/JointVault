import { Route, Routes } from "react-router";
import { Layout } from "./components/Layout";
import { Dashboard } from "./pages/Dashboard";
import { Catalog } from "./pages/Catalog";
import { FigureDetailPage } from "./pages/FigureDetail";
import { FigureFormPage } from "./pages/FigureForm";
import { Releases } from "./pages/Releases";
import { Accessories } from "./pages/Accessories";
import { Finances } from "./pages/Finances";
import { Franchises } from "./pages/Franchises";
import { Characters } from "./pages/Characters";
import { Arcs } from "./pages/Arcs";
import { ProductLines } from "./pages/ProductLines";
import { BackendMap } from "./pages/BackendMap";
import { NotFound } from "./pages/NotFound";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="figures" element={<Catalog />} />
        <Route path="figures/new" element={<FigureFormPage />} />
        <Route path="figures/:id" element={<FigureDetailPage />} />
        <Route path="figures/:id/edit" element={<FigureFormPage />} />
        <Route path="releases" element={<Releases />} />
        <Route path="accessories" element={<Accessories />} />
        <Route path="finances" element={<Finances />} />
        <Route path="franchises" element={<Franchises />} />
        <Route path="characters" element={<Characters />} />
        <Route path="arcs" element={<Arcs />} />
        <Route path="product-lines" element={<ProductLines />} />
        <Route path="backend" element={<BackendMap />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
