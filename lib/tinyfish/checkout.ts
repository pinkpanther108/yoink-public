const TINYFISH_AUTOMATION_API = 'https://agent.tinyfish.ai/v1/automation';

const CHECKOUT_GOAL = `
Navigate to the product page.
Click "Add to Cart" or the equivalent button.
Proceed to checkout.
If prompted for email, use the email from vault credentials.
Fill in shipping address fields using vault credentials.
Select the cheapest/standard shipping option.
Fill in payment fields: card number, expiry, and CVV from vault credentials.
Submit the order.
Wait for the order confirmation page.
Return the order number shown on the confirmation page.
If the order could not be placed (out of stock, payment declined, page error), say so and do not invent an order number.
Finish with JSON only: {"placed": true|false, "order_number": "<number or null>", "reason": "<short reason if not placed>"}
`;

function getApiKey(): string {
  const key = process.env.TINYFISH_API_KEY;
  if (!key || key.startsWith('TODO')) throw new Error('TINYFISH_API_KEY not configured');
  return key;
}

export async function fireCheckout(productUrl: string): Promise<{ runId: string }> {
  const res = await fetch(`${TINYFISH_AUTOMATION_API}/run-async`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': getApiKey(),
    },
    body: JSON.stringify({
      url: productUrl,
      goal: CHECKOUT_GOAL,
      use_vault: true,
      capture_config: { screenshots: true },
    }),
  });

  if (!res.ok) {
    throw new Error(`TinyFish HTTP ${res.status}: ${res.statusText}`);
  }

  const data = await res.json() as {
    run_id: string;
    error?: { code: string; message: string } | null;
  };

  if (data.error) {
    throw new Error(`TinyFish error ${data.error.code}: ${data.error.message}`);
  }

  return { runId: data.run_id };
}

export async function pollCheckoutRunStatus(runId: string): Promise<{
  done: boolean;
  success: boolean;
  orderNumber?: string;
}> {
  const res = await fetch(`${TINYFISH_AUTOMATION_API}/runs/${runId}`, {
    headers: { 'X-API-Key': getApiKey() },
  });

  if (res.status === 404) {
    return { done: true, success: false };
  }
  if (!res.ok) {
    throw new Error(`TinyFish HTTP ${res.status}: ${res.statusText}`);
  }

  const run = await res.json() as {
    run_id: string;
    status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
    result?: unknown;
    error?: unknown;
  };

  const terminalStates = ['COMPLETED', 'FAILED', 'CANCELLED'];
  if (!terminalStates.includes(run.status)) {
    return { done: false, success: false };
  }

  // A COMPLETED run only means the browser agent stopped. Count the order as placed only when
  // the agent reports it placed one and gives an order number. The old regex matched any
  // "order ..." text, so "Unable to place order because ..." was saved as order number "because".
  const resultText = run.result != null ? JSON.stringify(run.result) : '';
  const placed = /"placed"\s*:\s*true/i.test(resultText);
  const orderNumber = resultText.match(/"order_number"\s*:\s*"([A-Za-z0-9-]+)"/)?.[1];

  return {
    done: true,
    success: run.status === 'COMPLETED' && placed && !!orderNumber,
    orderNumber,
  };
}
