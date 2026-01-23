#!/usr/bin/env node
/**
 * MCP Server Test Script
 * 
 * Tests the C-RAG MCP server using the same protocol Cline uses.
 * Performs proper MCP handshake: initialize -> list tools -> call tool
 */

const MCP_URL = 'http://localhost:3847/mcp';

async function testMcpServer() {
    console.log('=== Testing C-RAG MCP Server ===\n');

    try {
        // Step 1: Initialize session
        console.log('1. Sending initialize request...');
        const initResponse = await fetch(MCP_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json, text/event-stream'
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                method: 'initialize',
                params: {
                    protocolVersion: '2024-11-05',
                    capabilities: {},
                    clientInfo: {
                        name: 'test-client',
                        version: '1.0.0'
                    }
                },
                id: 1
            })
        });

        const initText = await initResponse.text();
        console.log('   Status:', initResponse.status);
        console.log('   Headers:', Object.fromEntries(initResponse.headers));
        console.log('   Body:', initText.substring(0, 500));

        // Get session ID from response header
        const sessionId = initResponse.headers.get('mcp-session-id');
        console.log('   Session ID:', sessionId);

        if (!initResponse.ok) {
            console.error('\n❌ Initialize failed');
            return;
        }

        // Parse response to check for success
        let initResult;
        try {
            initResult = JSON.parse(initText);
            console.log('   Server info:', initResult.result?.serverInfo);
        } catch (e) {
            console.log('   (Response is not JSON, might be SSE)');
        }

        // Step 2: Send initialized notification
        console.log('\n2. Sending initialized notification...');
        const initedResponse = await fetch(MCP_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json, text/event-stream',
                'Mcp-Session-Id': sessionId || ''
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                method: 'notifications/initialized'
            })
        });
        console.log('   Status:', initedResponse.status);

        // Step 3: List tools
        console.log('\n3. Listing available tools...');
        const listResponse = await fetch(MCP_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json, text/event-stream',
                'Mcp-Session-Id': sessionId || ''
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                method: 'tools/list',
                id: 2
            })
        });

        const listText = await listResponse.text();
        console.log('   Status:', listResponse.status);

        try {
            const listResult = JSON.parse(listText);
            if (listResult.result?.tools) {
                console.log('   Tools found:');
                for (const tool of listResult.result.tools) {
                    console.log(`     - ${tool.name}: ${tool.description?.substring(0, 60)}...`);
                }
            } else {
                console.log('   Response:', listText.substring(0, 300));
            }
        } catch (e) {
            console.log('   Response:', listText.substring(0, 300));
        }

        // Step 4: Call rag_index_status
        console.log('\n4. Calling rag_index_status...');
        const callResponse = await fetch(MCP_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json, text/event-stream',
                'Mcp-Session-Id': sessionId || ''
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                method: 'tools/call',
                params: {
                    name: 'rag_index_status',
                    arguments: {}
                },
                id: 3
            })
        });

        const callText = await callResponse.text();
        console.log('   Status:', callResponse.status);
        console.log('   Response:', callText.substring(0, 500));

        console.log('\n=== Test Complete ===');

    } catch (error) {
        console.error('\n❌ Error:', error.message);
    }
}

testMcpServer();
