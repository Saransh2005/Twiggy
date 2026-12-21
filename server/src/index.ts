import 'dotenv/config';
import { createApp } from './app.js';
import { startOrderSimulator } from './services/simulator.js';

const port = Number(process.env.PORT || 3000);
const app = createApp();

app.listen(port, () => {
  startOrderSimulator();
  console.log(`Twiggy Genie server running on http://localhost:${port}`);
  console.log(`MCP Streamable HTTP endpoint: http://localhost:${port}/mcp`);
});
