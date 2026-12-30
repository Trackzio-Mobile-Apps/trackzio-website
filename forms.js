// Browser forms, using the original partner validation and country/region tables.
(() => {
  const form = document.querySelector('#help-name, #deletion-app, #partner-name')?.form;
  if (!form) return;
  const config = window.TRACKZIO_CONFIG || {};
  const byId = id => document.getElementById(id);
  const submit = form.querySelector('[type=submit]');
  const consent = Array.from(form.querySelectorAll('input[type=checkbox]')).at(-1);
  const track = (event, data) => window.gtag?.('event', event, data);
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const text = id => byId(id).value.trim();
  const element = (tag, className, label = '') => {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = label;
    return el;
  };

  function notify(message, success = false) {
    form.querySelector('[data-notice]')?.remove();
    const notice = element('p', success ? 'text-sm text-primary' : 'text-sm text-destructive', message);
    notice.dataset.notice = '';
    notice.setAttribute('role', success ? 'status' : 'alert');
    submit.before(notice);
  }

  // With no endpoint the visitor controls review, copying and delivery.
  function draftMode(subject) {
    submit.textContent = 'Prepare email draft';
    const note = element('p', 'text-sm text-muted-foreground',
      'Review your draft before sending it to Trackzio support. Preparing a draft sends nothing.');
    submit.before(note);
    const preview = element('div', 'space-y-3');
    preview.hidden = true;
    submit.after(preview);
    const clear = () => {
      preview.hidden = true;
      preview.replaceChildren();
    };
    for (const event of ['input', 'change', 'reset', 'clearErrors']) form.addEventListener(event, clear);
    return fields => {
      const body = Object.entries(fields).filter(([, value]) => value !== null && value !== '' && value !== undefined)
        .map(([key, value]) => key + ': ' + (Array.isArray(value) ? value.join(', ') : value)).join('\n');
      const text = element('textarea', 'w-full border rounded-xl p-3 bg-background text-sm');
      text.readOnly = true;
      text.rows = 9;
      text.setAttribute('aria-label', subject + ' draft');
      text.value = body;
      const action = element('button', 'font-semibold text-primary', 'Open email app');
      action.type = 'button';
      action.addEventListener('click', () => {
        location.href = 'mailto:developer@trackzio.com?subject=' + encodeURIComponent(subject) +
          '&body=' + encodeURIComponent(body);
      });
      preview.replaceChildren(element('p', 'text-sm', 'Unsent draft. If your mail app does not open or cuts off the message, copy the text and send it to developer@trackzio.com.'), text, action);
      preview.hidden = false;
      text.focus();
    };
  }

  function errors(messages) {
    for (const [key, message] of Object.entries(messages)) {
      const control = byId(key);
      if (!control) continue;
      const warning = element('p', 'mt-1 text-sm text-destructive', message);
      warning.id = key + '-error';
      warning.setAttribute('role', 'alert');
      const previous = control.getAttribute('aria-describedby');
      control.setAttribute('aria-describedby', warning.id);
      control.setAttribute('aria-invalid', 'true');
      (control.type === 'checkbox' ? control.closest('label') : control).after(warning);
      function clear() {
        warning.remove();
        control.setAttribute('aria-invalid', 'false');
        if (previous) control.setAttribute('aria-describedby', previous);
        else control.removeAttribute('aria-describedby');
        control.removeEventListener('input', clear);
        form.removeEventListener('clearErrors', clear);
      }
      control.addEventListener('input', clear);
      form.addEventListener('clearErrors', clear);
    }
    return Object.keys(messages).length > 0;
  }

  async function post(url, payload) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return { ok: response.ok, body: await response.json().catch(() => null) };
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    form.dispatchEvent(new Event('clearErrors'));
    form.querySelector('[data-notice]')?.remove();
  });

  if (byId('help-name')) {
    form.addEventListener('submit', () => {
      const name = text('help-name'), email = text('help-email'), message = text('help-message');
      const invalid = {};
      if (name.length < 2) invalid['help-name'] = 'Please enter your name (at least 2 characters).';
      if (!email) invalid['help-email'] = 'Email is required.';
      else if (!emailPattern.test(email)) invalid['help-email'] = 'Please enter a valid email address.';
      if (message.length < 10) invalid['help-message'] = 'Please enter a message (at least 10 characters).';
      else if (message.length > 5000) invalid['help-message'] = 'Message is too long (max 5,000 characters).';
      if (errors(invalid)) return notify('Please fix the form. Check the highlighted fields and try again.');
      track('help_center_message_submit', { page_name: 'help', form_id: 'help_contact' });
      const subject = encodeURIComponent('Help Center message from ' + name);
      const body = encodeURIComponent('Name: ' + name + '\nEmail: ' + email + '\n\n' + message);
      window.open('mailto:developer@trackzio.com?subject=' + subject + '&body=' + body, '_blank', 'noopener,noreferrer');
      form.reset();
      notify('Thank you! Your email app will open so you can send the message—we typically reply within 24–48 hours.', true);
    });
    return;
  }

  if (byId('deletion-app')) {
    consent.id = 'deletion-consent';
    const draft = !config.NEXT_PUBLIC_ACCOUNT_DELETION_ENDPOINT && draftMode('Account deletion request');
    const captcha = !draft && config.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
    let widget;
    if (captcha) {
      const target = element('div', '');
      target.id = 'deletion-captcha';
      submit.before(target);
      const script = document.createElement('script');
      script.src = 'https://www.google.com/recaptcha/api.js?render=explicit';
      script.onload = () => window.grecaptcha.ready(() => {
        widget = window.grecaptcha.render(target, {
          sitekey: captcha, callback: () => target.dispatchEvent(new Event('input'))
        });
      });
      document.head.append(script);
    }
    form.addEventListener('submit', async () => {
      if (submit.disabled) return;
      const fullName = text('deletion-full-name'), email = text('deletion-email'), reason = text('deletion-reason');
      const appId = text('deletion-app');
      const app = byId('deletion-app').selectedOptions[0]?.textContent;
      const token = widget === undefined ? '' : window.grecaptcha.getResponse(widget);
      const invalid = {};
      if (fullName.length < 2) invalid['deletion-full-name'] = 'Please enter your full name (at least 2 characters).';
      if (!email) invalid['deletion-email'] = 'Email address is required.';
      else if (!emailPattern.test(email)) invalid['deletion-email'] = 'Please enter a valid email address.';
      if (!appId || !app) invalid['deletion-app'] = 'Please select an app.';
      if (!reason) invalid['deletion-reason'] = 'Reason is required.';
      else if (reason.length < 10) invalid['deletion-reason'] = 'Please enter a reason (at least 10 characters).';
      else if (reason.length > 1000) invalid['deletion-reason'] = 'Reason is too long (max 1,000 characters).';
      if (!consent.checked) invalid['deletion-consent'] = 'You must confirm before submitting your request.';
      if (captcha && !token) invalid['deletion-captcha'] = 'Please complete the verification before submitting.';
      if (errors(invalid)) return notify('Please review the form. Some fields are missing or invalid.');
      if (draft) return draft({Name: fullName, Email: email, App: app, Reason: reason, Confirmation: 'I request deletion of this account and its data.'});
      const payload = { fullName, email, app, appId, reason, consent: true, platform: 'web' };
      if (captcha) Object.assign(payload, { recaptchaResponse: token, recaptchaToken: token });
      submit.disabled = true;
      try {
        const { ok, body } = await post(config.NEXT_PUBLIC_ACCOUNT_DELETION_ENDPOINT, payload);
        if (!ok) throw new Error(body?.error || 'Unable to submit your request right now.');
        track('account_deletion_request_submitted', { page_name: 'account_data_deletion', app_id: appId });
        form.reset();
        notify('Request submitted successfully. We received your request and will process it within 90 days.', true);
      } catch (error) {
        notify('Submission failed. ' + error.message);
      } finally {
        if (widget !== undefined) window.grecaptcha.reset(widget);
        submit.disabled = false;
      }
    });
    return;
  }

  const partnerDraft = !config.NEXT_PUBLIC_PARTNER_APPLICATION_ENDPOINT && draftMode('Partner application');

  // Partner-specific data and normalization rules from countries, regions and partnerForm.
  /** ISO countries with calling codes. Sorted by name at runtime. */
  const COUNTRY_ROWS = [
    ["AF", "Afghanistan", "93"],
    ["AL", "Albania", "355"],
    ["DZ", "Algeria", "213"],
    ["AD", "Andorra", "376"],
    ["AO", "Angola", "244"],
    ["AG", "Antigua and Barbuda", "1"],
    ["AR", "Argentina", "54"],
    ["AM", "Armenia", "374"],
    ["AU", "Australia", "61"],
    ["AT", "Austria", "43"],
    ["AZ", "Azerbaijan", "994"],
    ["BS", "Bahamas", "1"],
    ["BH", "Bahrain", "973"],
    ["BD", "Bangladesh", "880"],
    ["BB", "Barbados", "1"],
    ["BY", "Belarus", "375"],
    ["BE", "Belgium", "32"],
    ["BZ", "Belize", "501"],
    ["BJ", "Benin", "229"],
    ["BT", "Bhutan", "975"],
    ["BO", "Bolivia", "591"],
    ["BA", "Bosnia and Herzegovina", "387"],
    ["BW", "Botswana", "267"],
    ["BR", "Brazil", "55"],
    ["BN", "Brunei", "673"],
    ["BG", "Bulgaria", "359"],
    ["BF", "Burkina Faso", "226"],
    ["BI", "Burundi", "257"],
    ["CV", "Cabo Verde", "238"],
    ["KH", "Cambodia", "855"],
    ["CM", "Cameroon", "237"],
    ["CA", "Canada", "1"],
    ["CF", "Central African Republic", "236"],
    ["TD", "Chad", "235"],
    ["CL", "Chile", "56"],
    ["CN", "China", "86"],
    ["CO", "Colombia", "57"],
    ["KM", "Comoros", "269"],
    ["CG", "Congo", "242"],
    ["CR", "Costa Rica", "506"],
    ["CI", "Côte d’Ivoire", "225"],
    ["HR", "Croatia", "385"],
    ["CU", "Cuba", "53"],
    ["CY", "Cyprus", "357"],
    ["CZ", "Czechia", "420"],
    ["CD", "Democratic Republic of the Congo", "243"],
    ["DK", "Denmark", "45"],
    ["DJ", "Djibouti", "253"],
    ["DM", "Dominica", "1"],
    ["DO", "Dominican Republic", "1"],
    ["EC", "Ecuador", "593"],
    ["EG", "Egypt", "20"],
    ["SV", "El Salvador", "503"],
    ["GQ", "Equatorial Guinea", "240"],
    ["ER", "Eritrea", "291"],
    ["EE", "Estonia", "372"],
    ["SZ", "Eswatini", "268"],
    ["ET", "Ethiopia", "251"],
    ["FJ", "Fiji", "679"],
    ["FI", "Finland", "358"],
    ["FR", "France", "33"],
    ["GA", "Gabon", "241"],
    ["GM", "Gambia", "220"],
    ["GE", "Georgia", "995"],
    ["DE", "Germany", "49"],
    ["GH", "Ghana", "233"],
    ["GR", "Greece", "30"],
    ["GD", "Grenada", "1"],
    ["GT", "Guatemala", "502"],
    ["GN", "Guinea", "224"],
    ["GW", "Guinea-Bissau", "245"],
    ["GY", "Guyana", "592"],
    ["HT", "Haiti", "509"],
    ["HN", "Honduras", "504"],
    ["HK", "Hong Kong", "852"],
    ["HU", "Hungary", "36"],
    ["IS", "Iceland", "354"],
    ["IN", "India", "91"],
    ["ID", "Indonesia", "62"],
    ["IR", "Iran", "98"],
    ["IQ", "Iraq", "964"],
    ["IE", "Ireland", "353"],
    ["IL", "Israel", "972"],
    ["IT", "Italy", "39"],
    ["JM", "Jamaica", "1"],
    ["JP", "Japan", "81"],
    ["JO", "Jordan", "962"],
    ["KZ", "Kazakhstan", "7"],
    ["KE", "Kenya", "254"],
    ["KI", "Kiribati", "686"],
    ["KW", "Kuwait", "965"],
    ["KG", "Kyrgyzstan", "996"],
    ["LA", "Laos", "856"],
    ["LV", "Latvia", "371"],
    ["LB", "Lebanon", "961"],
    ["LS", "Lesotho", "266"],
    ["LR", "Liberia", "231"],
    ["LY", "Libya", "218"],
    ["LI", "Liechtenstein", "423"],
    ["LT", "Lithuania", "370"],
    ["LU", "Luxembourg", "352"],
    ["MO", "Macao", "853"],
    ["MG", "Madagascar", "261"],
    ["MW", "Malawi", "265"],
    ["MY", "Malaysia", "60"],
    ["MV", "Maldives", "960"],
    ["ML", "Mali", "223"],
    ["MT", "Malta", "356"],
    ["MH", "Marshall Islands", "692"],
    ["MR", "Mauritania", "222"],
    ["MU", "Mauritius", "230"],
    ["MX", "Mexico", "52"],
    ["FM", "Micronesia", "691"],
    ["MD", "Moldova", "373"],
    ["MC", "Monaco", "377"],
    ["MN", "Mongolia", "976"],
    ["ME", "Montenegro", "382"],
    ["MA", "Morocco", "212"],
    ["MZ", "Mozambique", "258"],
    ["MM", "Myanmar", "95"],
    ["NA", "Namibia", "264"],
    ["NR", "Nauru", "674"],
    ["NP", "Nepal", "977"],
    ["NL", "Netherlands", "31"],
    ["NZ", "New Zealand", "64"],
    ["NI", "Nicaragua", "505"],
    ["NE", "Niger", "227"],
    ["NG", "Nigeria", "234"],
    ["KP", "North Korea", "850"],
    ["MK", "North Macedonia", "389"],
    ["NO", "Norway", "47"],
    ["OM", "Oman", "968"],
    ["PK", "Pakistan", "92"],
    ["PW", "Palau", "680"],
    ["PS", "Palestine", "970"],
    ["PA", "Panama", "507"],
    ["PG", "Papua New Guinea", "675"],
    ["PY", "Paraguay", "595"],
    ["PE", "Peru", "51"],
    ["PH", "Philippines", "63"],
    ["PL", "Poland", "48"],
    ["PT", "Portugal", "351"],
    ["QA", "Qatar", "974"],
    ["RO", "Romania", "40"],
    ["RU", "Russia", "7"],
    ["RW", "Rwanda", "250"],
    ["KN", "Saint Kitts and Nevis", "1"],
    ["LC", "Saint Lucia", "1"],
    ["VC", "Saint Vincent and the Grenadines", "1"],
    ["WS", "Samoa", "685"],
    ["SM", "San Marino", "378"],
    ["ST", "Sao Tome and Principe", "239"],
    ["SA", "Saudi Arabia", "966"],
    ["SN", "Senegal", "221"],
    ["RS", "Serbia", "381"],
    ["SC", "Seychelles", "248"],
    ["SL", "Sierra Leone", "232"],
    ["SG", "Singapore", "65"],
    ["SK", "Slovakia", "421"],
    ["SI", "Slovenia", "386"],
    ["SB", "Solomon Islands", "677"],
    ["SO", "Somalia", "252"],
    ["ZA", "South Africa", "27"],
    ["KR", "South Korea", "82"],
    ["SS", "South Sudan", "211"],
    ["ES", "Spain", "34"],
    ["LK", "Sri Lanka", "94"],
    ["SD", "Sudan", "249"],
    ["SR", "Suriname", "597"],
    ["SE", "Sweden", "46"],
    ["CH", "Switzerland", "41"],
    ["SY", "Syria", "963"],
    ["TW", "Taiwan", "886"],
    ["TJ", "Tajikistan", "992"],
    ["TZ", "Tanzania", "255"],
    ["TH", "Thailand", "66"],
    ["TL", "Timor-Leste", "670"],
    ["TG", "Togo", "228"],
    ["TO", "Tonga", "676"],
    ["TT", "Trinidad and Tobago", "1"],
    ["TN", "Tunisia", "216"],
    ["TR", "Turkey", "90"],
    ["TM", "Turkmenistan", "993"],
    ["TV", "Tuvalu", "688"],
    ["UG", "Uganda", "256"],
    ["UA", "Ukraine", "380"],
    ["AE", "United Arab Emirates", "971"],
    ["GB", "United Kingdom", "44"],
    ["US", "United States", "1"],
    ["UY", "Uruguay", "598"],
    ["UZ", "Uzbekistan", "998"],
    ["VU", "Vanuatu", "678"],
    ["VA", "Vatican City", "39"],
    ["VE", "Venezuela", "58"],
    ["VN", "Vietnam", "84"],
    ["YE", "Yemen", "967"],
    ["ZM", "Zambia", "260"],
    ["ZW", "Zimbabwe", "263"],
  ];

  const COUNTRIES = COUNTRY_ROWS.map(([code, name, dial]) => ({ code, name, dial })).sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  const BY_CODE = new Map(COUNTRIES.map((country) => [country.code, country]));
  const BY_NAME = new Map(COUNTRIES.map((country) => [country.name, country]));

  function getCountry(code) {
    return BY_CODE.get(code.toUpperCase()) ?? null;
  }

  function getCountryByName(name) {
    return BY_NAME.get(name) ?? null;
  }

  /** Match a typed search against the country name, ISO code, or calling code. */
  function matchesPhoneCountry(country, raw) {
    const query = raw.trim().toLowerCase().replace(/^\+/, "");
    if (!query) return true;
    return (
      country.name.toLowerCase().includes(query) ||
      country.code.toLowerCase().startsWith(query) ||
      country.dial.startsWith(query)
    );
  }

  const TIMEZONE_COUNTRY = {
    "Asia/Kolkata": "IN",
    "Asia/Calcutta": "IN",
    "America/New_York": "US",
    "America/Detroit": "US",
    "America/Chicago": "US",
    "America/Denver": "US",
    "America/Boise": "US",
    "America/Phoenix": "US",
    "America/Los_Angeles": "US",
    "America/Anchorage": "US",
    "America/Juneau": "US",
    "America/Nome": "US",
    "America/Adak": "US",
    "Pacific/Honolulu": "US",
    "America/Indiana/Indianapolis": "US",
    "America/Kentucky/Louisville": "US",
    "Europe/London": "GB",
    "Europe/Paris": "FR",
    "Europe/Berlin": "DE",
    "Australia/Sydney": "AU",
    "Australia/Melbourne": "AU",
    "Pacific/Auckland": "NZ",
    "Asia/Dubai": "AE",
    "Asia/Singapore": "SG",
    "Asia/Tokyo": "JP",
    "America/Toronto": "CA",
    "America/Vancouver": "CA",
  };

  /** Best-effort country from the browser locale, then timezone. */
  function detectBrowserCountry() {
    if (typeof navigator === "undefined") return null;

    const locale = navigator.language || "";
    const region = locale.split("-").pop()?.toUpperCase() ?? "";
    if (/^[A-Z]{2}$/.test(region) && getCountry(region)) return region;

    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const mapped = TIMEZONE_COUNTRY[timeZone];
      if (mapped && getCountry(mapped)) return mapped;
    } catch {
      return null;
    }

    return null;
  }

  const REGIONS = {
    IN: [
      "Andaman and Nicobar Islands",
      "Andhra Pradesh",
      "Arunachal Pradesh",
      "Assam",
      "Bihar",
      "Chandigarh",
      "Chhattisgarh",
      "Dadra and Nagar Haveli and Daman and Diu",
      "Delhi",
      "Goa",
      "Gujarat",
      "Haryana",
      "Himachal Pradesh",
      "Jammu and Kashmir",
      "Jharkhand",
      "Karnataka",
      "Kerala",
      "Ladakh",
      "Lakshadweep",
      "Madhya Pradesh",
      "Maharashtra",
      "Manipur",
      "Meghalaya",
      "Mizoram",
      "Nagaland",
      "Odisha",
      "Puducherry",
      "Punjab",
      "Rajasthan",
      "Sikkim",
      "Tamil Nadu",
      "Telangana",
      "Tripura",
      "Uttar Pradesh",
      "Uttarakhand",
      "West Bengal",
    ],
    US: [
      "Alabama",
      "Alaska",
      "Arizona",
      "Arkansas",
      "California",
      "Colorado",
      "Connecticut",
      "Delaware",
      "District of Columbia",
      "Florida",
      "Georgia",
      "Hawaii",
      "Idaho",
      "Illinois",
      "Indiana",
      "Iowa",
      "Kansas",
      "Kentucky",
      "Louisiana",
      "Maine",
      "Maryland",
      "Massachusetts",
      "Michigan",
      "Minnesota",
      "Mississippi",
      "Missouri",
      "Montana",
      "Nebraska",
      "Nevada",
      "New Hampshire",
      "New Jersey",
      "New Mexico",
      "New York",
      "North Carolina",
      "North Dakota",
      "Ohio",
      "Oklahoma",
      "Oregon",
      "Pennsylvania",
      "Rhode Island",
      "South Carolina",
      "South Dakota",
      "Tennessee",
      "Texas",
      "Utah",
      "Vermont",
      "Virginia",
      "Washington",
      "West Virginia",
      "Wisconsin",
      "Wyoming",
    ],
    CA: [
      "Alberta",
      "British Columbia",
      "Manitoba",
      "New Brunswick",
      "Newfoundland and Labrador",
      "Northwest Territories",
      "Nova Scotia",
      "Nunavut",
      "Ontario",
      "Prince Edward Island",
      "Quebec",
      "Saskatchewan",
      "Yukon",
    ],
    AU: [
      "Australian Capital Territory",
      "New South Wales",
      "Northern Territory",
      "Queensland",
      "South Australia",
      "Tasmania",
      "Victoria",
      "Western Australia",
    ],
    GB: ["England", "Northern Ireland", "Scotland", "Wales"],
  };

  /** ISO 3166-2 subdivision codes, so a geo lookup can select the state name. */
  const REGION_CODES = {
    IN: {
      AN: "Andaman and Nicobar Islands",
      AP: "Andhra Pradesh",
      AR: "Arunachal Pradesh",
      AS: "Assam",
      BR: "Bihar",
      CH: "Chandigarh",
      CG: "Chhattisgarh",
      DH: "Dadra and Nagar Haveli and Daman and Diu",
      DL: "Delhi",
      GA: "Goa",
      GJ: "Gujarat",
      HR: "Haryana",
      HP: "Himachal Pradesh",
      JK: "Jammu and Kashmir",
      JH: "Jharkhand",
      KA: "Karnataka",
      KL: "Kerala",
      LA: "Ladakh",
      LD: "Lakshadweep",
      MP: "Madhya Pradesh",
      MH: "Maharashtra",
      MN: "Manipur",
      ML: "Meghalaya",
      MZ: "Mizoram",
      NL: "Nagaland",
      OD: "Odisha",
      OR: "Odisha",
      PY: "Puducherry",
      PB: "Punjab",
      RJ: "Rajasthan",
      SK: "Sikkim",
      TN: "Tamil Nadu",
      TS: "Telangana",
      TG: "Telangana",
      TR: "Tripura",
      UP: "Uttar Pradesh",
      UT: "Uttarakhand",
      UK: "Uttarakhand",
      WB: "West Bengal",
    },
    US: {
      AL: "Alabama",
      AK: "Alaska",
      AZ: "Arizona",
      AR: "Arkansas",
      CA: "California",
      CO: "Colorado",
      CT: "Connecticut",
      DE: "Delaware",
      DC: "District of Columbia",
      FL: "Florida",
      GA: "Georgia",
      HI: "Hawaii",
      ID: "Idaho",
      IL: "Illinois",
      IN: "Indiana",
      IA: "Iowa",
      KS: "Kansas",
      KY: "Kentucky",
      LA: "Louisiana",
      ME: "Maine",
      MD: "Maryland",
      MA: "Massachusetts",
      MI: "Michigan",
      MN: "Minnesota",
      MS: "Mississippi",
      MO: "Missouri",
      MT: "Montana",
      NE: "Nebraska",
      NV: "Nevada",
      NH: "New Hampshire",
      NJ: "New Jersey",
      NM: "New Mexico",
      NY: "New York",
      NC: "North Carolina",
      ND: "North Dakota",
      OH: "Ohio",
      OK: "Oklahoma",
      OR: "Oregon",
      PA: "Pennsylvania",
      RI: "Rhode Island",
      SC: "South Carolina",
      SD: "South Dakota",
      TN: "Tennessee",
      TX: "Texas",
      UT: "Utah",
      VT: "Vermont",
      VA: "Virginia",
      WA: "Washington",
      WV: "West Virginia",
      WI: "Wisconsin",
      WY: "Wyoming",
    },
    CA: {
      AB: "Alberta",
      BC: "British Columbia",
      MB: "Manitoba",
      NB: "New Brunswick",
      NL: "Newfoundland and Labrador",
      NT: "Northwest Territories",
      NS: "Nova Scotia",
      NU: "Nunavut",
      ON: "Ontario",
      PE: "Prince Edward Island",
      QC: "Quebec",
      SK: "Saskatchewan",
      YT: "Yukon",
    },
    AU: {
      ACT: "Australian Capital Territory",
      NSW: "New South Wales",
      NT: "Northern Territory",
      QLD: "Queensland",
      SA: "South Australia",
      TAS: "Tasmania",
      VIC: "Victoria",
      WA: "Western Australia",
    },
    GB: {
      ENG: "England",
      NIR: "Northern Ireland",
      SCT: "Scotland",
      WLS: "Wales",
    },
  };

  function regionKeywords(countryName, regionName) {
    const code = getCountryByName(countryName)?.code ?? "";
    const codes = REGION_CODES[code];
    if (!codes) return "";
    return Object.entries(codes)
      .filter(([, name]) => name === regionName)
      .map(([abbreviation]) => abbreviation)
      .join(" ");
  }

  function regionsForCountry(countryName) {
    const country = getCountryByName(countryName);
    if (!country) return [];
    return REGIONS[country.code] ?? [];
  }

  function matchRegion(regions, value, countryCode = "") {
    const needle = value.trim().toLowerCase();
    if (!needle) return "";
    const exact = regions.find((region) => region.toLowerCase() === needle);
    if (exact) return exact;

    const code = countryCode.trim().toUpperCase();
    const codes = code ? REGION_CODES[code] : undefined;
    if (!codes) return "";
    const suffix = value.trim().toUpperCase().split("-").pop() || "";
    const named = codes[suffix];
    return named && regions.includes(named) ? named : "";
  }

  /** Collector apps that have a partner model. Visitors pick categories, not app names. */
  const DEAL_OPTIONS = [
    { id: "coins", label: "Coins", app: "Coinzy" },
    { id: "bullion", label: "Bullion", app: "Coinzy" },
    { id: "banknotes", label: "Banknotes and paper money", app: "Banknote" },
    { id: "antiques", label: "Antiques", app: "Antiqzy" },
    { id: "rocks", label: "Rocks, minerals and gems", app: "Rockzy" },
    { id: "other", label: "Other", app: null },
  ];

  /** Query values used by app pages: /partners?category=coins */
  const CATEGORY_QUERY_TO_DEAL = {
    coins: "coins",
    banknotes: "banknotes",
    antiques: "antiques",
    rocks: "rocks",
  };

  /** App page id → category query value. */
  const APP_PARTNER_CATEGORY = {
    coinzy: "coins",
    banknotes: "banknotes",
    antiqzy: "antiques",
    rockzy: "rocks",
  };

  const PARTNER_TYPES = [
    { id: "shop", label: "Shop or dealer" },
    { id: "expert", label: "Expert or appraiser" },
    { id: "creator", label: "Creator or club" },
    { id: "other", label: "Other" },
  ];

  const SELL_TODAY_OPTIONS = [
    "Physical shop",
    "Own website",
    "eBay",
    "Etsy",
    "Whatnot",
    "Shows and fairs",
    "Other",
  ];

  const EXPERIENCE_OPTIONS = ["Under 2", "2–5", "5–10", "10–20", "20+"];

  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  const PARTNER_FIELD_LIMITS = {
    fullName: 60,
    businessName: 100,
    email: 254,
    cityState: 80,
    website: 200,
    specialties: 150,
    memberships: 150,
    notes: 500,
    otherDetail: 150,
  };

  function categoryFromQuery(value) {
    if (!value) return null;
    return CATEGORY_QUERY_TO_DEAL[value.trim().toLowerCase()] ?? null;
  }

  function appsForCategories(categories) {
    const apps = [];
    for (const option of DEAL_OPTIONS) {
      if (!categories.includes(option.id) || !option.app) continue;
      if (!apps.includes(option.app)) apps.push(option.app);
    }
    return apps;
  }

  function firstNameFrom(fullName) {
    return fullName.trim().split(/\s+/)[0] ?? "";
  }

  function clean(value) {
    return value.replace(/\s+/g, " ").trim();
  }

  function otherChoice(detail) {
    return `Other: ${clean(detail)}`;
  }

  function checkOtherDetail(selected, detail, emptyMessage) {
    if (!selected) return undefined;
    const text = clean(detail);
    if (!text) return emptyMessage;
    if (text.length > PARTNER_FIELD_LIMITS.otherDetail) return "Please keep this to 150 characters.";
    return undefined;
  }

  function normalizeWebsite(value) {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const url = new URL(withProtocol);
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      if (!url.hostname.includes(".")) return null;
      return url.toString();
    } catch {
      return null;
    }
  }

  function toE164(countryCode, national) {
    const country = getCountry(countryCode);
    if (!country) return null;
    const digits = national.replace(/[^\d]/g, "").replace(/^0+/, "");
    if (!digits) return null;
    const e164 = `+${country.dial}${digits}`;
    const totalDigits = e164.slice(1).length;
    if (totalDigits < 8 || totalDigits > 15) return null;
    if (digits.length < 6 || digits.length > 14) return null;
    return e164;
  }

  function validatePartnerApplication(
    input,
  ) {
    const errors = {};

    const partnerTypeOther = clean(input.partnerTypeOther);
    const categoryOther = clean(input.categoryOther);
    const sellTodayOther = clean(input.sellTodayOther);
    const wantsOtherPartner = input.partnerTypes.includes("other");
    const dealsInOther = input.categories.includes("other");
    const sellsSomewhereElse = input.partnerTypes.includes("shop") && input.sellToday.includes("Other");

    const partnerTypes = PARTNER_TYPES.filter((type) => input.partnerTypes.includes(type.id)).map((type) =>
      type.id === "other" && partnerTypeOther ? otherChoice(partnerTypeOther) : type.label,
    );
    if (input.partnerTypes.length === 0 || partnerTypes.length !== input.partnerTypes.length) {
      errors.partnerTypes = "Please choose how you want to partner.";
    }
    const partnerTypeOtherError = checkOtherDetail(
      wantsOtherPartner,
      input.partnerTypeOther,
      "Please tell us how you want to partner.",
    );
    if (partnerTypeOtherError) errors.partnerTypeOther = partnerTypeOtherError;

    const categories = DEAL_OPTIONS.filter((deal) => input.categories.includes(deal.id)).map((deal) =>
      deal.id === "other" && categoryOther ? otherChoice(categoryOther) : deal.label,
    );
    if (input.categories.length === 0 || categories.length !== input.categories.length) {
      errors.categories = "Please choose what you deal in.";
    }
    const categoryOtherError = checkOtherDetail(dealsInOther, input.categoryOther, "Please tell us what else you deal in.");
    if (categoryOtherError) errors.categoryOther = categoryOtherError;

    const sellTodayOtherError = checkOtherDetail(
      sellsSomewhereElse,
      input.sellTodayOther,
      "Please tell us where else you sell.",
    );
    if (sellTodayOtherError) errors.sellTodayOther = sellTodayOtherError;

    const fullName = clean(input.fullName);
    if (fullName.length < 2) {
      errors.fullName = "Please enter your full name.";
    } else if (fullName.length > PARTNER_FIELD_LIMITS.fullName) {
      errors.fullName = "Please enter a shorter name.";
    }

    const email = input.email.trim().toLowerCase();
    if (!email) {
      errors.email = "Please enter your email.";
    } else if (email.length > PARTNER_FIELD_LIMITS.email || !EMAIL_PATTERN.test(email)) {
      errors.email = "Please enter a valid email.";
    }

    const phoneCountry = input.phoneCountry.trim().toUpperCase();
    if (!phoneCountry || !getCountry(phoneCountry)) {
      errors.phoneCountry = "Please choose a country code.";
    }

    const phoneDigits = input.phoneNational.trim();
    if (!phoneDigits) {
      errors.phone = "Please enter your phone number.";
    } else if (phoneCountry && getCountry(phoneCountry) && !toE164(phoneCountry, phoneDigits)) {
      errors.phone = "Please enter a valid phone number.";
    }

    const countryName = input.country.trim();
    if (!countryName || !getCountryByName(countryName)) {
      errors.country = "Please choose your country.";
    }

    const websiteRaw = input.website.trim();
    const website = websiteRaw ? normalizeWebsite(websiteRaw) : null;
    if (websiteRaw.length > PARTNER_FIELD_LIMITS.website) {
      errors.website = "Please enter a shorter link.";
    } else if (websiteRaw && !website) {
      errors.website = "Please enter a valid link.";
    }

    if (!EXPERIENCE_OPTIONS.includes(input.years)) {
      errors.years = "Please choose your years of experience.";
    }

    const businessName = clean(input.businessName);
    if (businessName.length > PARTNER_FIELD_LIMITS.businessName) {
      errors.businessName = "Please enter a shorter business or page name.";
    }

    const cityState = clean(input.cityState);
    if (cityState.length > PARTNER_FIELD_LIMITS.cityState) {
      errors.cityState = "Please enter a shorter city and state.";
    }

    const specialties = clean(input.specialties);
    if (specialties.length > PARTNER_FIELD_LIMITS.specialties) {
      errors.specialties = "Please keep specialties to 150 characters.";
    }

    const memberships = clean(input.memberships);
    if (memberships.length > PARTNER_FIELD_LIMITS.memberships) {
      errors.memberships = "Please keep memberships to 150 characters.";
    }

    const notes = input.notes.trim();
    if (notes.length > PARTNER_FIELD_LIMITS.notes) {
      errors.notes = "Please keep this to 500 characters.";
    }

    if (!input.consent) {
      errors.consent = "Please agree so we can contact you about this application.";
    }

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    const phone = toE164(phoneCountry, phoneDigits);
    if (!phone) {
      return { ok: false, errors: { phone: "Please enter a valid phone number." } };
    }

    const isShop = input.partnerTypes.includes("shop");
    const sellToday = isShop
      ? SELL_TODAY_OPTIONS.filter((option) => input.sellToday.includes(option)).map((option) =>
          option === "Other" && sellTodayOther ? otherChoice(sellTodayOther) : option,
        )
      : [];

    const nameParts = fullName.split(" ");

    return {
      ok: true,
      application: {
        partnerTypes,
        categories,
        apps: appsForCategories(input.categories),
        fullName,
        firstName: nameParts[0],
        lastName: nameParts.slice(1).join(" "),
        businessName: businessName || null,
        email,
        phone,
        country: countryName,
        cityState: cityState || null,
        website,
        years: input.years,
        specialties: specialties || null,
        memberships: memberships || null,
        sellToday: isShop && sellToday.length > 0 ? sellToday : null,
        notes: notes || null,
      },
    };
  }

  function thanksMessage(firstName) {
    return `Thanks, ${firstName}. We've got your application and will reply within 2-5 business days.`;
  }

  const PARTNER_SENT_TOAST = "Application sent. We'll reply within 2 business days.";
  const PARTNER_SEND_FAILED_TOAST = "Couldn't send. Please try again.";

  const field = key => byId('partner-' + key);
  consent.id = 'partner-consent';
  const [types, categories] = form.querySelectorAll('fieldset');
  const selling = element('fieldset', '');
  const legend = element('legend', types.querySelector('legend').className, 'Where do you sell today?');
  const grid = element('div', types.querySelector('div').className);
  for (const option of SELL_TODAY_OPTIONS) {
    const label = types.querySelector('label').cloneNode(true);
    label.replaceChildren(label.querySelector('input'), option);
    grid.append(label);
  }
  selling.append(legend, grid);
  field('notes').parentElement.before(selling);

  function choices(group, id, options, question, example) {
    group.id = 'partner-' + id;
    const inputs = Array.from(group.querySelectorAll('input[type=checkbox]'));
    const detail = element('div', 'mt-3');
    const label = element('label', 'mb-1.5 block text-sm font-medium text-foreground', question + ' ');
    label.append(element('span', 'text-destructive', '*'));
    const extra = element('input', field('name').className);
    extra.id = label.htmlFor = group.id + '-other';
    extra.placeholder = example;
    extra.maxLength = PARTNER_FIELD_LIMITS.otherDetail;
    detail.append(label, extra);
    group.append(detail);
    const values = () => inputs.filter(input => input.checked).map(input => input.value);
    inputs.forEach((input, i) => {
      input.value = options[i].id || options[i];
      const row = input.closest('label');
      if (group === categories) {
        input.checked = input.value === categoryFromQuery(new URLSearchParams(location.search).get('category'));
      }
      function update() {
        row.style.borderColor = input.checked ? 'hsl(var(--primary))' : '';
        row.style.backgroundColor = input.checked ? 'hsl(var(--primary) / 0.1)' : '';
        detail.hidden = !inputs.at(-1).checked;
        if (input.value === 'shop') {
          selling.hidden = !input.checked;
          if (!input.checked) {
            selling.querySelectorAll('input:checked').forEach(box => {
              box.checked = false;
              box.dispatchEvent(new Event('change'));
            });
          }
        }
      }
      input.addEventListener('change', update);
      update();
    });
    return values;
  }

  const partnerTypes = choices(types, 'type', PARTNER_TYPES, 'How else do you want to partner?', 'e.g. Auction house, museum, publisher');
  const deals = choices(categories, 'category', DEAL_OPTIONS, 'What else do you deal in?', 'e.g. Trading cards, vinyl, watches');
  const sellingWhere = choices(selling, 'sell', SELL_TODAY_OPTIONS, 'Where else do you sell?', 'e.g. Instagram, a local market');
  field('notes').addEventListener('input', () => {
    field('notes-count').textContent = field('notes').value.length + '/' + PARTNER_FIELD_LIMITS.notes;
  });

  function picker(button, title, options, choose) {
    button.removeAttribute('aria-controls');
    button.addEventListener('click', () => {
      const dialog = element('dialog', 'rounded-xl border border-border bg-background text-foreground shadow-lg');
      dialog.style.cssText = 'position:fixed;margin:0;padding:8px;max-height:48vh;overflow:hidden';
      dialog.setAttribute('aria-label', title);
      const search = element('input', field('name').className);
      search.placeholder = title;
      search.setAttribute('aria-label', title);
      const list = element('div', 'mt-1');
      list.style.cssText = 'max-height:34vh;overflow:auto';
      dialog.append(search, list);
      function refresh() {
        list.replaceChildren();
        const query = search.value.trim().toLowerCase();
        for (const item of options()) {
          if (query && !item.matches(query)) continue;
          const entry = element('button', 'w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-muted', item.label);
          entry.type = 'button';
          entry.addEventListener('click', () => {
            choose(item.value);
            button.dispatchEvent(new Event('input'));
            dialog.close();
          });
          list.append(entry);
        }
        if (!list.childElementCount) list.append(element('p', 'p-2 text-sm', title.includes('state') ? 'No state found.' : 'No country found.'));
      }
      search.addEventListener('input', refresh);
      dialog.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (event.target === search) list.querySelector('button')?.focus();
          else if (event.key === 'ArrowDown') event.target.nextElementSibling?.focus();
          else (event.target.previousElementSibling || search).focus();
        }
        if (event.key === 'Enter' && event.target === search) {
          event.preventDefault();
          list.querySelector('button')?.click();
        }
      });
      dialog.addEventListener('click', event => {
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
      });
      dialog.addEventListener('close', () => {
        button.setAttribute('aria-expanded', 'false');
        dialog.remove();
        button.focus({ preventScroll: true });
      });
      document.body.append(dialog);
      refresh();
      button.setAttribute('aria-expanded', 'true');
      dialog.showModal();
      const box = button.getBoundingClientRect();
      dialog.style.width = Math.min(innerWidth - 16, Math.max(box.width, 256)) + 'px';
      dialog.style.left = Math.max(8, Math.min(box.left, innerWidth - dialog.offsetWidth - 8)) + 'px';
      dialog.style.top = Math.max(8, box.bottom + dialog.offsetHeight + 8 <= innerHeight ? box.bottom + 4 : box.top - dialog.offsetHeight - 4) + 'px';
      search.focus();
    });
  }

  const countryButton = field('country');
  const phoneButton = form.querySelector('button[aria-label="Country code"]');
  phoneButton.id = 'partner-phone-picker';
  const city = field('city');
  const cityWrap = city.parentElement;
  field('region')?.parentElement.remove();
  const regionWrap = element('div', '');
  const regionLabel = element('label', cityWrap.querySelector('label').className, 'State or region');
  const regionButton = countryButton.cloneNode(true);
  regionButton.id = regionLabel.htmlFor = 'partner-region';
  regionWrap.append(regionLabel, regionButton);
  cityWrap.before(regionWrap);
  let country, phone, region = '', locationEdited = false, phoneEdited = false;

  function setLabel(button, value, fallback) {
    const span = button.querySelector('span');
    span.textContent = value || fallback;
    span.classList.toggle('text-muted-foreground', !value);
  }
  function setPhone(item) {
    phone = item;
    field('phone-country').value = item?.code || '';
    setLabel(phoneButton, item && '+' + item.dial + ' ' + item.name, 'Code');
    phoneButton.dispatchEvent(new Event('input'));
  }
  function setRegion(value) {
    region = value;
    setLabel(regionButton, region, 'Choose a state');
    city.maxLength = PARTNER_FIELD_LIMITS.cityState - (region ? region.length + 2 : 0);
    city.value = city.value.slice(0, city.maxLength);
  }
  function setCountry(item, locality = '', state = '') {
    country = item;
    form.querySelector('input[name=country]').value = item?.name || '';
    setLabel(countryButton, item?.name, 'Choose a country');
    const regions = regionsForCountry(item?.name || '');
    regionWrap.hidden = !regions.length;
    cityWrap.querySelector('label').textContent = regions.length ? 'City' : 'City and state';
    city.value = regions.length ? locality : [locality, state].filter(Boolean).join(', ');
    setRegion(matchRegion(regions, state, item?.code || ''));
    if (item && (!phoneEdited || locationEdited)) setPhone(item);
  }

  const countryOptions = () => COUNTRIES.map(item => ({
    label: item.name, value: item, matches: query => (item.name + ' ' + item.code + ' ' + item.dial).toLowerCase().includes(query)
  }));
  picker(countryButton, 'Search country', countryOptions, item => {
    locationEdited = true;
    setCountry(item);
    city.dispatchEvent(new Event('input'));
  });
  picker(phoneButton, 'Search country or code', () => COUNTRIES.map(item => ({
    label: '+' + item.dial + ' ' + item.name, value: item, matches: query => matchesPhoneCountry(item, query)
  })), item => {
    phoneEdited = true;
    setPhone(item);
  });
  picker(regionButton, 'Search state', () => regionsForCountry(country.name).map(item => ({
    label: item, value: item, matches: query => (item + ' ' + regionKeywords(country.name, item)).toLowerCase().includes(query)
  })), item => {
    locationEdited = true;
    setRegion(item);
    city.dispatchEvent(new Event('input'));
  });
  city.addEventListener('input', () => { locationEdited = true; });

  setCountry(getCountry(detectBrowserCountry() || ''));
  if (config.visitorEndpoint) {
    fetch(config.visitorEndpoint).then(response => response.ok ? response.json() : {})
      .then(data => {
        if (!locationEdited && data.country) setCountry(getCountry(data.country) || country, data.city, data.region);
      }).catch(() => { /* Locale and manual entry remain available. */ });
  }

  if (navigator.geolocation) {
    const locate = element('button', 'text-sm font-semibold text-primary', 'Use my location');
    locate.type = 'button';
    const hint = element('p', 'text-xs text-muted-foreground',
      'Optional. Uses the internet and shares approximate coordinates with BigDataCloud to find your city.');
    hint.setAttribute('role', 'status');
    countryButton.after(locate, hint);
    let edits = 0;
    form.addEventListener('input', () => { edits++; });
    locate.onclick = () => {
      const version = edits;
      const fail = () => {
        locate.disabled = false;
        hint.textContent = 'Location unavailable. Enter it manually or retry using BigDataCloud.';
      };
      if (!navigator.onLine) return fail();
      locationEdited = true;
      locate.disabled = true;
      navigator.geolocation.getCurrentPosition(async ({coords}) => {
        try {
          const query = new URLSearchParams({latitude:coords.latitude.toFixed(2),
            longitude:coords.longitude.toFixed(2), localityLanguage:'en'});
          const response = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?' + query);
          if (!response.ok) return fail();
          const place = await response.json();
          const item = getCountry(place.countryCode) || getCountryByName(place.countryName || '');
          if (!item) return fail();
          if (version === edits) {
            setCountry(item, place.city || place.locality || '', place.principalSubdivision || place.principalSubdivisionCode || '');
            city.dispatchEvent(new Event('input'));
            hint.textContent = 'Please check your detected location before continuing.';
          }
          locate.disabled = false;
        } catch { fail(); }
      }, fail, {enableHighAccuracy:false, timeout:8000, maximumAge:300000});
    };
  }

  function partnerErrors(issues) {
    const ids = {
      partnerTypes: 'type', categories: 'category', fullName: 'name', businessName: 'business',
      phoneCountry: 'phone-picker', cityState: 'city', partnerTypeOther: 'type-other',
      categoryOther: 'category-other', sellTodayOther: 'sell-other'
    };
    errors(Object.fromEntries(Object.entries(issues).map(([key, value]) => ['partner-' + (ids[key] || key), value])));
  }
  function thanks(name) {
    const message = element('p', 'type-lead text-foreground', thanksMessage(name));
    message.setAttribute('role', 'status');
    form.replaceWith(message);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function failed(reason) {
    notify(reason === 'validation' ? 'Please check the highlighted fields and try again.' : PARTNER_SEND_FAILED_TOAST);
    track('partner_application_error', { page_name: 'partners', reason });
  }
  form.addEventListener('submit', async () => {
    if (submit.disabled) return;
    const value = key => field(key).value;
    if (value('fax').trim()) return thanks(firstNameFrom(value('name')) || 'there');
    const result = validatePartnerApplication({
      partnerTypes: partnerTypes(), categories: deals(), sellToday: sellingWhere(),
      fullName: value('name'), businessName: value('business'), email: value('email'),
      phoneCountry: phone?.code || '', phoneNational: value('phone'), country: country?.name || '',
      cityState: [city.value.trim(), region].filter(Boolean).join(', '), website: value('website'),
      years: value('years'), specialties: value('specialties'), memberships: value('memberships'),
      notes: value('notes'), consent: consent.checked, partnerTypeOther: value('type-other'),
      categoryOther: value('category-other'), sellTodayOther: value('sell-other')
    });
    if (!result.ok) {
      partnerErrors(result.errors);
      return failed('validation');
    }
    const { firstName, lastName, ...application } = result.application;
    if (partnerDraft) return partnerDraft({
      Name: application.fullName, Business: application.businessName, Email: application.email,
      Phone: application.phone, Country: application.country, 'City and region': application.cityState,
      Partnership: application.partnerTypes, Categories: application.categories, Apps: application.apps,
      'Sales channels': application.sellToday, Website: application.website, Experience: application.years,
      Specialties: application.specialties, Memberships: application.memberships, Notes: application.notes,
      Consent: 'I agree to be contacted about this application.'
    });
    submit.disabled = true;
    submit.textContent = 'Sending…';
    try {
      const { ok, body } = await post(config.NEXT_PUBLIC_PARTNER_APPLICATION_ENDPOINT, {
        ...application, consent: true, platform: 'web'
      });
      if (!ok || !body?.ok) {
        if (body?.errors) partnerErrors(body.errors);
        return failed('save');
      }
      track('partner_application_submit', {
        page_name: 'partners', partner_types: application.partnerTypes.join(', '), apps: application.apps.join(', ')
      });
      thanks(body.firstName || firstName);
    } catch {
      failed('save');
    } finally {
      submit.disabled = false;
      submit.textContent = 'Send application';
    }
  });
})();
