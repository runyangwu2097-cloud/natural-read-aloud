export function validateConnection({ server, token } = {}) {
  const url = new URL(server);
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" ||
      url.search || url.hash || !/^[A-Za-z0-9_-]{32,}$/.test(token)) {
    throw new Error("请输入 HTTPS 服务地址和有效的访问令牌。");
  }
  return { server: url.origin, token };
}

export async function loadConnection() {
  const { connection } = await chrome.storage.local.get("connection");
  if (connection) return connection;
  try {
    const response = await fetch(chrome.runtime.getURL("connection.json"));
    if (response.ok) return validateConnection(await response.json());
  } catch {
    // A generic extension build does not include operator credentials.
  }
  return null;
}

export function authorizedRequest(connection, path, options = {}) {
  return fetch(connection.server + path, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${connection.token}` },
    credentials: "omit",
    redirect: "error",
  });
}
