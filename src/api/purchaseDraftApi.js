import api from "@/api/api";

export const createPurchaseDraft = (payload) =>
  api.post("/api/admin/purchase/draft", payload).then((res) => res.data);

export const getPurchaseDrafts = (adminId) =>
  api
    .get(`/api/admin/purchase/draft/${adminId}`)
    .then((res) => res.data);

export const updatePurchaseDraft = (draftId, payload) =>
  api
    .put(`/api/admin/purchase/draft/${draftId}`, payload)
    .then((res) => res.data);

export const deletePurchaseDraft = (draftId) =>
  api
    .delete(`/api/admin/purchase/draft/${draftId}`)
    .then((res) => res.data);
