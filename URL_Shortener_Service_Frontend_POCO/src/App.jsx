import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import "./App.css";
import Dashboard from "./pages/Dashboard";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import URL_ShortenerPage from "./pages/URL_ShortenerPage";
import QR_GeneratorPage from "./pages/QR_GeneratorPage";
import MyLinksPage from "./pages/MyLinksPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import AnalyticsPage from "./pages/AnalyticsPage";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-vh-100 d-flex flex-column">
          <Navbar/>
          <main className="flex-grow-1">
            <Routes>
              <Route path="/" element={<Dashboard/>} />
              <Route path="/poco-url-shortener" element={<URL_ShortenerPage/>} />
              <Route path="/poco-qr-generator" element={<QR_GeneratorPage/>} />
              <Route path="/my-links" element={<MyLinksPage/>} />
              <Route path="/login" element={<LoginPage/>} />
              <Route path="/register" element={<RegisterPage/>} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/analytics/qr/:qrId" element={<AnalyticsPage mode="qr" />} />
              <Route path="/analytics/url/:shortCode" element={<AnalyticsPage mode="url" />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;