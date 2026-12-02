export async function callRpc(client, fn, args) {
  const { data, error } = await client.rpc(fn, args);
  if (error) {
    const e = new Error(error.message);
    e.status = /no existe|no vÃ¡lido|no valido|no se puede|no permitida|autorizado|requerid|debe/i.test(error.message) ? 400 : 500;
    throw e;
  }
  return data;
}