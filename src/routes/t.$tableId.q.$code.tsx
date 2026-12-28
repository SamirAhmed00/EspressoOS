import { createFileRoute, redirect } from "@tanstack/react-router";

// Additive alias for the backend-printed table QR path
// (GET /branches/{branchId}/tables/{tableId}/qr returns
// path=/t/{slug}/q/{code}). Redirects to the existing guest menu URL
// /t/{slug}?v={code}; the existing route and UI are unchanged.
export const Route = createFileRoute("/t/$tableId/q/$code")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/t/$tableId",
      params: { tableId: params.tableId },
      search: { v: params.code },
      replace: true,
    });
  },
});
