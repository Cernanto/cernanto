// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// Run only on the new, local default tenant created by apps.yaml.
export async function seedLoans(settings) {
  const root = 'http://127.0.0.1:18081/fineract-provider/api/v1/';
  let admin = settings.FIN_ADMIN;
  async function api(path, body, method = body ? 'POST' : 'GET') {
    const response = await fetch(root + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: {
        'Fineract-Platform-TenantId': 'default',
        'Content-Type': 'application/json',
        Authorization: 'Basic ' + Buffer.from('mifos:' + admin).toString('base64'),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const msg = (result.errors ?? [])
        .map((e) => e.parameterName + ' ' + e.userMessageGlobalisationCode)
        .join(', ');
      throw Object.assign(
        new Error(method + ' ' + path + ' returned ' + response.status + ' ' + msg),
        { status: response.status },
      );
    }
    return result;
  }
  try {
    await api('offices');
  } catch (error) {
    if (error.status !== 401) throw error;
    // Rotate the initial password in this disposable local installation.
    admin = 'password';
    const account = await api('users/1');
    if (account.username !== 'mifos') throw new Error('Unexpected initial account');
    await api(
      'users/1',
      { password: settings.FIN_ADMIN, repeatPassword: settings.FIN_ADMIN },
      'PUT',
    );
    admin = settings.FIN_ADMIN;
  }
  const roleName = 'Cernanto lending reader';
  let role = (await api('roles')).find((r) => r.name === roleName);
  if (!role) {
    const r = await api('roles', { name: roleName, description: 'Read demo clients and loans' });
    role = { id: r.resourceId };
  }
  await api(
    'roles/' + role.id + '/permissions',
    { permissions: { READ_CLIENT: true, READ_LOAN: true, READ_LOANPRODUCT: true } },
    'PUT',
  );
  if (!(await api('users')).some((u) => u.username === 'cernanto-reader')) {
    await api('users', {
      username: 'cernanto-reader',
      firstname: 'Local',
      lastname: 'Reader',
      officeId: 1,
      email: 'reader@lending.example.test',
      password: settings.FIN_READER,
      repeatPassword: settings.FIN_READER,
      sendPasswordToEmail: false,
      roles: [role.id],
    });
  }
  const date = new Date().toISOString().slice(0, 10);
  const format = { locale: 'en', dateFormat: 'yyyy-MM-dd' };
  const externalId = 'CERN-CLIENT-1';
  let client = (await api('clients?externalId=' + externalId)).pageItems.find(
    (c) => c.externalId === externalId,
  );
  if (!client) {
    const c = await api('clients', {
      ...format,
      officeId: 1,
      legalFormId: 1,
      externalId,
      firstname: 'Alder',
      lastname: 'Example',
      active: true,
      activationDate: date,
      submittedOnDate: date,
    });
    client = { id: c.clientId };
  }
  const terms = {
    numberOfRepayments: 10,
    repaymentEvery: 1,
    repaymentFrequencyType: 2,
    interestRatePerPeriod: 0,
    interestType: 0,
    interestCalculationPeriodType: 1,
    amortizationType: 1,
    principal: 1000,
    transactionProcessingStrategyCode: 'mifos-standard-strategy',
  };
  const name = 'Cernanto sample lending';
  let product = (await api('loanproducts')).find((p) => p.name === name);
  if (!product) {
    const created = await api('loanproducts', {
      ...terms,
      locale: 'en',
      name,
      shortName: 'CRNT',
      currencyCode: 'USD',
      digitsAfterDecimal: 2,
      interestRateFrequencyType: 2,
      accountingRule: 1,
      daysInYearType: 365,
      daysInMonthType: 30,
      isInterestRecalculationEnabled: false,
      isLinkedToFloatingInterestRates: false,
      includeInBorrowerCycle: false,
      useBorrowerCycle: false,
    });
    product = { id: created.resourceId };
  }
  let loan = ((await api('clients/' + client.id + '/accounts')).loanAccounts ?? []).find(
    (l) => l.productId === product.id,
  );
  if (!loan) {
    const r = await api('loans', {
      ...format,
      ...terms,
      clientId: client.id,
      productId: product.id,
      externalId: 'CERN-LOAN-1',
      loanType: 'individual',
      submittedOnDate: date,
      expectedDisbursementDate: date,
      loanTermFrequency: 10,
      loanTermFrequencyType: 2,
    });
    loan = { id: r.loanId };
  }
  const path = 'loans/' + loan.id;
  const detail = () => api(path + '?associations=transactions');
  if ((await detail()).status.pendingApproval)
    await api(path + '?command=approve', {
      ...format,
      approvedOnDate: date,
      approvedLoanAmount: 1000,
    });
  if ((await detail()).status.waitingForDisbursal)
    await api(path + '?command=disburse', { ...format, actualDisbursementDate: date });
  const current = await detail();
  if (
    !current.transactions?.some((t) => t.externalId === 'CERN-REPAYMENT-1') &&
    current.summary?.principalOutstanding === 1000
  )
    await api(path + '/transactions?command=repayment', {
      ...format,
      transactionDate: date,
      transactionAmount: 100,
      externalId: 'CERN-REPAYMENT-1',
    });
  const result = await detail();
  if (result.summary?.principalOutstanding !== 900)
    throw new Error('Unexpected loan balance: ' + result.status.value);
  console.log(
    'Fineract · client ' + client.id + ', loan ' + loan.id + ', principal remaining USD 900',
  );
}
