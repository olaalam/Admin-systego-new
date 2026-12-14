// src/api/api.js
import axios from "axios";

const api = axios.create({
  // Vite استخدام
  baseURL: import.meta.env.VITE_API_BASE_URL,


  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    config.headers.delete?.("Content-Type");
    delete config.headers["Content-Type"];
  }
  return config;
});

export default api;