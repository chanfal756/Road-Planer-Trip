export default function handler(request, response) {
  response.status(200).json({
    body: "Hello from the latest deployment!",
    version: "2.0.5",
    timestamp: new Date().toISOString()
  });
}
