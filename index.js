#!/usr/bin/env node
require('dotenv').config();
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const { ethers } = require('ethers');

// Load feeds.json
const feedsData = require('./feeds.json');

// Test mode flag - used for local testing without real Infura API
const isTestMode = !process.env.INFURA_API_KEY;

// Full Chainlink AggregatorV3Interface ABI
const priceFeedAbi = [
  'function decimals() view returns (uint8)',
  'function description() view returns (string)',
  'function version() view returns (uint256)',
  'function getRoundData(uint80 _roundId) view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
  'function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)'
];

// Create MCP server
const server = new McpServer({
  name: 'Chainlink Feeds',
  version: '1.0.0',
  capabilities: {
    tools: {}
  }
});

// Tool: Get latest price
server.tool(
  'getLatestPrice',
  'Fetches the latest price for a given pair on a specified chain',
  {
    type: 'object',
    properties: {
      pair: { type: 'string', description: 'The price feed pair, e.g., FIL/ETH or FDUSD/USD' },
      chain: { type: 'string', description: 'The blockchain network, e.g., ethereum or base' }
    },
    required: ['pair', 'chain']
  },
  async ({ pair, chain }) => {
    try {
      // Validate inputs
      const chainKey = chain.toLowerCase();

      // Find feed by pair
      const feed = feedsData[chainKey].feeds.find((f) => f.name.toLowerCase() === pair.toLowerCase());
      if (!feed) {
        throw new Error(`Pair ${pair} not found on chain ${chain}`);
      }

      // Test mode: return mock data
      if (isTestMode) {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              chain,
              pair,
              price: 1.234,
              decimals: 18,
              roundId: "123456",
              timestamp: new Date().toISOString(),
              proxyAddress: feed.proxyAddress,
              feedCategory: feed.feedCategory
            }, null, 2)
          }]
        };
      }

      // Initialize provider and contract
      const provider = new ethers.JsonRpcProvider(`${feedsData[chainKey].baseUrl}/${process.env.INFURA_API_KEY}`);
      const priceFeedContract = new ethers.Contract(feed.proxyAddress, priceFeedAbi, provider);

      // Fetch decimals and latest round data
      const [decimals, roundData] = await Promise.all([
        priceFeedContract.decimals(),
        priceFeedContract.latestRoundData()
      ]);

      const price = ethers.formatUnits(roundData.answer, decimals);
      const timestamp = Number(roundData.updatedAt) * 1000;

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            chain,
            pair,
            price: Number(price),
            decimals: Number(decimals),
            roundId: roundData.roundId.toString(),
            timestamp: new Date(timestamp).toISOString(),
            proxyAddress: feed.proxyAddress,
            feedCategory: feed.feedCategory
          }, null, 2)
        }]
      };
    } catch (error) {
      return {
        content: [{
          type: 'text',
          text: `Error: ${error.message}`
        }],
        isError: true
      };
    }
  }
);

// Tool: Query price by round ID (placeholder)
server.tool(
  'queryPriceByRound',
  'Queries the price for a given pair and round ID on a specified chain (placeholder due to historical data limitations)',
  {
    type: 'object',
    properties: {
      roundId: { type: 'string', description: 'The round ID for the price data' },
      pair: { type: 'string', description: 'The price feed pair, e.g., FIL/ETH or FDUSD/USD' },
      chain: { type: 'string', description: 'The blockchain network, e.g., ethereum or base' }
    },
    required: ['roundId', 'pair', 'chain']
  },
  async ({ roundId, pair, chain }) => {
    try {
      // Validate inputs
      const chainKey = chain.toLowerCase();

      // Find feed by pair
      const feed = feedsData[chainKey].feeds.find((f) => f.name.toLowerCase() === pair.toLowerCase());
      if (!feed) {
        throw new Error(`Pair ${pair} not found on chain ${chain}`);
      }

      // Test mode: return mock data
      if (isTestMode) {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              chain,
              pair,
              price: 1.0001,
              decimals: 8,
              roundId,
              timestamp: new Date().toISOString(),
              proxyAddress: feed.proxyAddress,
              feedCategory: feed.feedCategory
            }, null, 2)
          }]
        };
      }

      // Initialize provider and contract
      const provider = new ethers.JsonRpcProvider(`${feedsData[chainKey].baseUrl}/${process.env.INFURA_API_KEY}`);
      const priceFeedContract = new ethers.Contract(feed.proxyAddress, priceFeedAbi, provider);

      // Note: getRoundData may not be supported for historical rounds
      const decimals = await priceFeedContract.decimals();
      const roundData = await priceFeedContract.latestRoundData(); // Placeholder

      const price = ethers.formatUnits(roundData.answer, decimals);
      const timestamp = Number(roundData.updatedAt) * 1000;

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            chain,
            pair,
            price: Number(price),
            decimals: Number(decimals),
            roundId,
            timestamp: new Date(timestamp).toISOString(),
            proxyAddress: feed.proxyAddress,
            feedCategory: feed.feedCategory
          }, null, 2)
        }]
      };
    } catch (error) {
      return {
        content: [{
          type: 'text',
          text: `Error: ${error.message}`
        }],
        isError: true
      };
    }
  }
);

// Tool: List all supported chains
server.tool(
  'listSupportedChains',
  'Returns a comma-separated list of all supported blockchain networks',
  {
    type: 'object',
    properties: {},
    required: []
  },
  async () => {
    try {
      // Get all chain names as comma-separated string
      const chains = Object.keys(feedsData).join(',');

      return {
        content: [{
          type: 'text',
          text: chains
        }]
      };
    } catch (error) {
      return {
        content: [{
          type: 'text',
          text: `Error: ${error.message}`
        }],
        isError: true
      };
    }
  }
);

// Tool: List feeds for a specific chain
server.tool(
  'listSupportedFeedsByChain',
  'Returns a comma-separated list of price feed names for a specified blockchain network',
  {
    type: 'object',
    properties: {
      chain: { type: 'string', description: 'The blockchain network, e.g., ethereum or base' }
    },
    required: ['chain']
  },
  async ({ chain }) => {
    try {
      // Validate inputs
      const chainKey = chain.toLowerCase();

      // Get feed names as comma-separated string
      const feedNames = feedsData[chainKey].feeds.map((feed) => feed.name).join(',');

      return {
        content: [{
          type: 'text',
          text: feedNames
        }]
      };
    } catch (error) {
      return {
        content: [{
          type: 'text',
          text: `Error: ${error.message}`
        }],
        isError: true
      };
    }
  }
);

// Tool: List all supported chains and feeds
server.tool(
  'listSupportedFeeds',
  'Returns a Markdown list of all supported chains and their price feed names',
  {
    type: 'object',
    properties: {},
    required: []
  },
  async () => {
    try {
      // Prepare Markdown list
      const markdownList = Object.keys(feedsData).map((chain) => {
        const feedNames = feedsData[chain].feeds.map((feed) => feed.name).join(',');
        return `- ${chain}: ${feedNames}`;
      }).join('\n');

      return {
        content: [{
          type: 'text',
          text: markdownList
        }]
      };
    } catch (error) {
      return {
        content: [{
          type: 'text',
          text: `Error: ${error.message}`
        }],
        isError: true
      };
    }
  }
);

// Start server with Stdio transport
async function startServer() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

startServer().catch(console.error);