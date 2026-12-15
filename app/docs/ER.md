# Numera — ER diagram

Every table in the Numera database, grouped by area, with how they link. Generated from the live database by `npm run docs` — regenerate after every migration; never edit by hand.

Source: PostgreSQL 17.11 (Homebrew) (175 migrations). 517 tables, 1485 links. Last made: 15-Dec-2026.

Reading the diagrams (they show keys and links only; every column is in the table list under each diagram): `PK` primary key · `FK` link to another table · a line `}o--||` means "many … belong to one …". Business tables carry `company_id` (the company they belong to); account-wide tables carry `tenant_id`. Each area is the module whose features declare the table, or whose table prefix it shares.

## Areas

- [Core and shared](#er-core-and-shared) (43) — `account_group`, `app_session`, `app_user`, `audit_log`, `branch`, `ca_review_item`, `company`, `company_setting`, `currency`, `fiscal_year`, `godown`, `gst_rate`, `gst_registration`, `item`, `ledger`, `lns_application`, `lns_claim`, `lns_condition`, `lns_guarantee`, `lns_guarantee_fee`, `lns_move`, `portal_link`, `push_vapid`, `role`, `schema_migrations`, `setting_default`, `state`, `stock_move`, `tds_entry`, `tenant`, `timesheet`, `trade_doc`, `trd_bid`, `trd_counterparty`, `trd_platform`, `trd_setting`, `trd_unit`, `trd_unit_bill`, `uqc`, `user_company`, `voucher`, `voucher_item`, `voucher_line`
- [1.1 Accounting](#er-accounting) (20) — `bank_instrument`, `bank_statement_line`, `bill_ref`, `budget`, `budget_line`, `cost_allocation`, `cost_category`, `cost_centre`, `currency_rate`, `epay_batch`, `epay_item`, `group_template`, `number_counter`, `number_series`, `party_reminder`, `recurring_journal`, `recurring_journal_run`, `voucher_template`, `voucher_type`, `voucher_type_template`
- [1.2 GST compliance](#er-gst-compliance) (8) — `einvoice`, `ewaybill`, `gst_notice`, `gst_notice_step`, `gst_pmt06`, `gst_setoff`, `gstr2b`, `ims_action`
- [1.3 TDS/TCS](#er-tds-tcs) (2) — `tds_cert`, `tds_challan`
- [1.4 Fixed assets](#er-fixed-assets) (5) — `asset`, `asset_class`, `asset_move`, `depreciation_run`, `it_block_opening`
- [1.5 Bank feeds and UPI](#er-bank-feeds-and-upi) (9) — `bfu_connection`, `bfu_consent`, `bfu_line`, `bfu_rule`, `bfu_setting`, `bfu_settlement`, `bfu_settlement_line`, `bfu_sync`, `bfu_vpa`
- [2.1 Licences and renewals](#er-licences-and-renewals) (10) — `lic_file`, `lic_inspection`, `lic_licence`, `lic_obligation`, `lic_obligation_done`, `lic_period`, `lic_reminder`, `lic_renewal`, `lic_setting`, `lic_type`
- [2.2 Labour law compliance](#er-labour-law-compliance) (12) — `lab_accident`, `lab_bonus`, `lab_contract_month`, `lab_contract_worker`, `lab_contractor`, `lab_establishment`, `lab_filing`, `lab_inspection`, `lab_maternity`, `lab_min_wage`, `lab_profile`, `lab_settings`
- [3.1 Treasury](#er-treasury) (5) — `borrowing`, `dp_statement`, `investment`, `investment_accrual`, `lc_bg`
- [3.2 Costing and MIS](#er-costing-and-mis) (2) — `mis_pack`, `std_cost`
- [3.3 Internal audit](#er-internal-audit) (4) — `audit_query`, `caro_item`, `control_test`, `risk_control`
- [3.4 Company secretarial](#er-company-secretarial) (4) — `cs_director`, `cs_filing`, `cs_meeting`, `cs_register`
- [3.5 Documents](#er-documents) (3) — `doc_approval`, `doc_item`, `doc_version`
- [3.6 Capex projects](#er-capex-projects) (2) — `capex_capitalisation`, `capex_project`
- [4.1 Sales and billing](#er-sales-and-billing) (20) — `beat`, `beat_call`, `commission_run`, `company_dsc`, `mail_log`, `mail_setting`, `party_address`, `payment_promise`, `portal_notice`, `price_list`, `price_list_item`, `print_template`, `print_template_party`, `recurring_invoice`, `recurring_run`, `salesman`, `scheme`, `signed_doc`, `trade_doc_line`, `van_day`
- [4.2 POS](#er-pos) (4) — `pos_bill`, `pos_cash_move`, `pos_counter`, `pos_shift`
- [4.3 CRM](#er-crm) (7) — `crm_campaign`, `crm_contact`, `crm_note`, `crm_target`, `crm_task`, `lead`, `lead_activity`
- [4.4 Projects and services](#er-projects-and-services) (4) — `project`, `project_bill`, `project_task`, `staff_rate`
- [4.5 Exports and imports](#er-exports-and-imports) (5) — `exim_licence`, `exim_lut`, `import_payment`, `import_settlement`, `shipping_bill`
- [4.6 Dealer management](#er-dealer-management) (15) — `dealer`, `dealer_application`, `dealer_application_doc`, `dealer_apply_link`, `dealer_claim`, `dealer_order`, `dealer_payment_note`, `dealer_return`, `dealer_sale`, `dealer_scheme`, `dealer_stock_count`, `dms_dealer_area`, `dms_target`, `dms_territory`, `field_visit`
- [4.7 Service and warranty](#er-service-and-warranty) (5) — `complaint`, `service_contract`, `service_contract_bill`, `service_ticket`, `warranty`
- [4.8 Subscriptions](#er-subscriptions) (16) — `sub_bill`, `sub_bill_line`, `sub_coupon`, `sub_event`, `sub_line`, `sub_mandate`, `sub_plan`, `sub_reminder`, `sub_request`, `sub_revrec`, `sub_run`, `sub_setting`, `sub_signup`, `sub_signup_page`, `sub_subscription`, `sub_usage`
- [4.9 Customer portal](#er-customer-portal) (12) — `cp_confirm`, `cp_dispute`, `cp_doc`, `cp_event`, `cp_login`, `cp_payment`, `cp_quote_reply`, `cp_reorder`, `cp_session`, `cp_setting`, `cp_tds`, `cp_webhook`
- [4.10 Appointments](#er-appointments) (10) — `apt_block`, `apt_booking`, `apt_hours`, `apt_notice`, `apt_resource`, `apt_setting`, `apt_type`, `apt_type_resource`, `apt_type_staff`, `apt_webhook`
- [5.1 Government tenders](#er-government-tenders) (15) — `gt_bidder`, `gt_check`, `gt_competitor`, `gt_consignee`, `gt_corrigendum`, `gt_delivery`, `gt_doc`, `gt_order`, `gt_order_line`, `gt_ra_round`, `gt_security`, `gt_settings`, `gt_task`, `gt_tender`, `gt_watch`
- [6.1 Purchase](#er-purchase) (8) — `bill_of_entry`, `landed_cost`, `landed_cost_line`, `msme_form1_reason`, `msme_reminder`, `vendor_doc`, `vendor_profile`, `vendor_upload`
- [6.2 Sourcing](#er-sourcing) (4) — `rate_contract`, `rfq`, `rfq_vendor`, `vendor_contract`
- [7.1 Vendor portal](#er-vendor-portal) (7) — `po_ack`, `vendor_asn`, `vendor_balance_conf`, `vendor_change`, `vendor_login`, `vendor_query`, `vendor_session`
- [7.2 Vendor management](#er-vendor-management) (26) — `supplier_application`, `supplier_application_doc`, `supplier_category`, `supplier_reg_link`, `vms_announcement`, `vms_announcement_read`, `vms_auction`, `vms_auction_bid`, `vms_auction_bidder`, `vms_bill_match`, `vms_doc_request`, `vms_epd_request`, `vms_epd_setting`, `vms_invoice`, `vms_kyc_review`, `vms_match_setting`, `vms_pay_run`, `vms_pay_run_line`, `vms_payment_hold`, `vms_scar`, `vms_setting`, `vms_supplier_risk`, `vms_tender`, `vms_tender_bidder`, `vms_tender_notice`, `vms_tender_query`
- [8.1 Helpdesk](#er-helpdesk) (16) — `hd_canned`, `hd_contact_link`, `hd_holiday`, `hd_inbound`, `hd_kb_article`, `hd_kb_category`, `hd_message`, `hd_outbound`, `hd_plan`, `hd_plan_bill`, `hd_rule`, `hd_setting`, `hd_sla`, `hd_team`, `hd_team_member`, `hd_ticket`
- [8.2 Timesheets](#er-timesheets) (3) — `tsx_setting`, `tsx_timer`, `tsx_week`
- [9.1 Marketing](#er-marketing) (17) — `mkt_campaign`, `mkt_click`, `mkt_consent_log`, `mkt_contact`, `mkt_form`, `mkt_form_entry`, `mkt_journey`, `mkt_journey_run`, `mkt_list`, `mkt_list_member`, `mkt_message`, `mkt_provider`, `mkt_setting`, `mkt_suppression`, `mkt_survey`, `mkt_survey_answer`, `mkt_template`
- [10.1 WhatsApp](#er-whatsapp) (11) — `wa_auto_rule`, `wa_catalog`, `wa_conversation`, `wa_message`, `wa_number`, `wa_order`, `wa_otp`, `wa_pay_link`, `wa_purpose`, `wa_quick_reply`, `wa_setting`
- [11.1 Equipment rental](#er-equipment-rental) (11) — `rent_bill`, `rent_booking`, `rent_booking_line`, `rent_deposit`, `rent_item`, `rent_move`, `rent_move_line`, `rent_rate`, `rent_request`, `rent_setting`, `rent_unit`
- [12.1 eCommerce sync](#er-ecommerce-sync) (9) — `ecom_channel`, `ecom_listing`, `ecom_order`, `ecom_order_line`, `ecom_return`, `ecom_settlement`, `ecom_settlement_line`, `ecom_sync_log`, `ecom_tax_credit`
- [13.1 Inventory and warehouse](#er-inventory-and-warehouse) (9) — `batch`, `item_group`, `item_kit`, `item_tax`, `item_unit`, `serial`, `serial_move`, `stock_doc`, `user_godown`
- [13.2 Front desk](#er-front-desk) (1) — `gate_entry`
- [13.3 Logistics](#er-logistics) (6) — `dispatch`, `dispatch_stop`, `freight_bill`, `freight_rate`, `item_weight`, `transporter`
- [13.4 Warehouse operations](#er-warehouse-operations) (4) — `bin`, `bin_move`, `package`, `pick_list`
- [14.1 Fleet management](#er-fleet-management) (19) — `fleet_assignment`, `fleet_challan`, `fleet_defect`, `fleet_document`, `fleet_driver`, `fleet_driver_txn`, `fleet_fuel`, `fleet_incident`, `fleet_inspection`, `fleet_job`, `fleet_odometer`, `fleet_posting`, `fleet_service_plan`, `fleet_toll`, `fleet_trip`, `fleet_trip_expense`, `fleet_tyre`, `fleet_tyre_move`, `fleet_vehicle`
- [15.1 ESG and BRSR](#er-esg-and-brsr) (15) — `esg_activity`, `esg_answer`, `esg_factor`, `esg_gov`, `esg_item_map`, `esg_lock`, `esg_partner`, `esg_policy`, `esg_safety`, `esg_settings`, `esg_site`, `esg_spend_map`, `esg_target`, `esg_waste`, `esg_water`
- [16.1 Manufacturing](#er-manufacturing) (6) — `bom`, `bom_line`, `jobwork_doc`, `production_order`, `qc_inspection`, `qc_plan`
- [16.2 Plant maintenance](#er-plant-maintenance) (4) — `machine`, `machine_reading`, `maint_job`, `pm_plan`
- [16.3 Shop floor](#er-shop-floor) (2) — `floor_entry`, `machine_rate`
- [16.4 Product lifecycle](#er-product-lifecycle) (11) — `plm_bom`, `plm_bom_line`, `plm_doc`, `plm_doc_file`, `plm_eco`, `plm_eco_event`, `plm_ecr`, `plm_part`, `plm_part_mfr`, `plm_part_rev`, `plm_stage`
- [17.1 Payroll and HR](#er-payroll-and-hr) (42) — `appraisal`, `appraisal_cycle`, `att_request`, `attendance`, `candidate`, `emp_asset`, `employee`, `employee_loan`, `employee_skill`, `exit_case`, `exit_clearance`, `exit_settlement`, `expense_claim`, `expense_claim_line`, `expense_receipt`, `holiday`, `hr_letter`, `hr_letter_template`, `job_opening`, `leave_opening`, `leave_request`, `leave_type`, `onboarding_task`, `org_department`, `org_designation`, `org_grade`, `org_position`, `payroll_run`, `payslip`, `punch`, `punch_import`, `roster`, `salary_component`, `salary_structure`, `shift`, `skill`, `statutory_payment`, `tax_declaration`, `training`, `training_seat`, `travel_policy`, `trip`
- [17.2 Staff planning](#er-staff-planning) (5) — `pln_member`, `pln_request`, `pln_role`, `pln_shift`, `pln_template`
- [18.1 Platform services](#er-platform-services) (26) — `access_profile`, `addon_install`, `alert_snooze`, `api_key`, `approval_delegate`, `approval_request`, `approval_rule`, `audit_seal`, `company_backup`, `company_invite`, `company_module`, `compliance_done`, `console_log`, `console_plan`, `console_subscription`, `custom_field`, `custom_value`, `demo_account`, `import_run`, `import_voucher_map`, `login_event`, `report_view`, `saved_report`, `user_setting`, `webhook`, `webhook_delivery`
- [18.2 Editions](#er-editions) (4) — `client_request`, `push_subscription`, `sync_key`, `sync_snapshot`
- [18.3 AI and smart features](#er-ai-and-smart-features) (9) — `ai_draft`, `ai_question`, `ai_usage`, `benchmark_consent`, `benchmark_pool`, `gst_notice_draft`, `gst_notice_paper`, `month_close`, `season_event`

<a id="er-core-and-shared"></a>

# Core and shared

```mermaid
erDiagram
  account_group {
    uuid id PK
    uuid company_id FK
    uuid parent_id FK
  }
  app_session {
    uuid id PK
    uuid user_id FK
    uuid company_id FK
  }
  app_user {
    uuid id PK
    uuid tenant_id FK
  }
  audit_log {
    int8 id PK
  }
  branch {
    uuid id PK
    uuid company_id FK
    uuid gst_registration_id FK
  }
  ca_review_item {
    uuid id PK
    uuid company_id FK
    uuid reviewed_by FK
  }
  company {
    uuid id PK
    uuid tenant_id FK
  }
  company_setting {
    uuid company_id PK
    text key PK
    uuid updated_by FK
  }
  currency {
    bpchar code PK
  }
  fiscal_year {
    uuid id PK
    uuid company_id FK
  }
  godown {
    uuid id PK
    uuid company_id FK
    uuid branch_id FK
    uuid parent_id FK
    uuid job_ledger_id FK
  }
  gst_rate {
    numeric rate PK
    date valid_from PK
  }
  gst_registration {
    uuid id PK
    uuid company_id FK
  }
  item {
    uuid id PK
    uuid company_id FK
    uuid group_id FK
    text uqc FK
    uuid supplier_id FK
  }
  ledger {
    uuid id PK
    uuid company_id FK
    uuid group_id FK
    bpchar state_code FK
    bpchar currency FK
    uuid price_list_id FK
    uuid salesman_id FK
    uuid beat_id FK
  }
  lns_application {
    uuid id PK
    uuid company_id FK
    uuid borrowing_id FK
    uuid created_by FK
  }
  lns_claim {
    uuid id PK
    uuid company_id FK
    uuid borrowing_id FK
    uuid asset_ledger_id FK
    uuid sanction_voucher_id FK
    uuid adjust_voucher_id FK
    uuid created_by FK
  }
  lns_condition {
    uuid id PK
    uuid claim_id FK
  }
  lns_guarantee {
    uuid id PK
    uuid company_id FK
    uuid borrowing_id FK
  }
  lns_guarantee_fee {
    uuid id PK
    uuid guarantee_id FK
    uuid voucher_id FK
  }
  lns_move {
    uuid id PK
    uuid claim_id FK
    uuid bank_ledger_id FK
    uuid voucher_id FK
  }
  portal_link {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid created_by FK
  }
  push_vapid {
    int4 id PK
  }
  role {
    uuid id PK
    uuid tenant_id FK
  }
  schema_migrations {
    text file PK
  }
  setting_default {
    text key PK
  }
  state {
    bpchar code PK
  }
  stock_move {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid item_id FK
    uuid godown_id FK
    uuid trade_doc_id FK
    uuid stock_doc_id FK
    uuid batch_id FK
  }
  tds_entry {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid party_ledger_id FK
    uuid cert_id FK
    uuid challan_id FK
  }
  tenant {
    uuid id PK
    uuid created_by FK
  }
  timesheet {
    uuid id PK
    uuid company_id FK
    uuid project_id FK
    uuid task_id FK
    uuid user_id FK
    uuid billed_voucher_id FK
    uuid ticket_id FK
  }
  trade_doc {
    uuid id PK
    uuid company_id FK
    uuid party_ledger_id FK
    uuid branch_id FK
    uuid approved_by FK
    uuid created_by FK
  }
  trd_bid {
    uuid id PK
    uuid unit_id FK
  }
  trd_counterparty {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid platform_id FK
  }
  trd_platform {
    uuid id PK
    uuid company_id FK
    uuid bank_ledger_id FK
  }
  trd_setting {
    uuid company_id PK
    uuid discount_ledger_id FK
    uuid charges_ledger_id FK
    uuid gst_ledger_id FK
    uuid payable_ledger_id FK
  }
  trd_unit {
    uuid id PK
    uuid company_id FK
    uuid platform_id FK
    uuid party_ledger_id FK
    uuid voucher_id FK
    uuid paid_voucher_id FK
    uuid created_by FK
  }
  trd_unit_bill {
    uuid unit_id PK
    text bill_name PK
  }
  uqc {
    text code PK
  }
  user_company {
    uuid user_id PK
    uuid company_id PK
    uuid role_id FK
    uuid profile_id FK
  }
  voucher {
    uuid id PK
    uuid company_id FK
    uuid voucher_type_id FK
    uuid series_id FK
    uuid branch_id FK
    uuid gst_registration_id FK
    uuid party_ledger_id FK
    bpchar place_of_supply FK
    bpchar currency FK
    uuid created_by FK
    uuid salesman_id FK
  }
  voucher_item {
    uuid voucher_id PK
    int4 line_no PK
    uuid item_id FK
    uuid godown_id FK
    text uqc FK
    uuid from_doc_id FK
  }
  voucher_line {
    uuid id PK
    uuid voucher_id FK
    uuid ledger_id FK
    bpchar fx_currency FK
  }
  account_group }o--|| company : "company_id"
  account_group }o--|| account_group : "parent_id"
  app_session }o--|| app_user : "user_id"
  app_session }o--|| company : "company_id"
  app_user }o--|| tenant : "tenant_id"
  branch }o--|| gst_registration : "gst_registration_id"
  branch }o--|| company : "company_id"
  ca_review_item }o--|| company : "company_id"
  ca_review_item }o--|| app_user : "reviewed_by"
  company }o--|| tenant : "tenant_id"
  company_setting }o--|| company : "company_id"
  company_setting }o--|| setting_default : "key"
  company_setting }o--|| app_user : "updated_by"
  fiscal_year }o--|| company : "company_id"
  godown }o--|| company : "company_id"
  godown }o--|| branch : "branch_id"
  godown }o--|| godown : "parent_id"
  godown }o--|| ledger : "job_ledger_id"
  gst_registration }o--|| company : "company_id"
  item }o--|| company : "company_id"
  item }o--|| uqc : "uqc"
  item }o--|| ledger : "supplier_id"
  ledger }o--|| company : "company_id"
  ledger }o--|| account_group : "group_id"
  ledger }o--|| state : "state_code"
  ledger }o--|| currency : "currency"
  lns_application }o--|| company : "company_id"
  lns_application }o--|| app_user : "created_by"
  lns_claim }o--|| voucher : "adjust_voucher_id"
  lns_claim }o--|| app_user : "created_by"
  lns_claim }o--|| company : "company_id"
  lns_claim }o--|| ledger : "asset_ledger_id"
  lns_claim }o--|| voucher : "sanction_voucher_id"
  lns_condition }o--|| lns_claim : "claim_id"
  lns_guarantee }o--|| company : "company_id"
  lns_guarantee_fee }o--|| lns_guarantee : "guarantee_id"
  lns_guarantee_fee }o--|| voucher : "voucher_id"
  lns_move }o--|| lns_claim : "claim_id"
  lns_move }o--|| ledger : "bank_ledger_id"
  lns_move }o--|| voucher : "voucher_id"
  portal_link }o--|| company : "company_id"
  portal_link }o--|| ledger : "ledger_id"
  portal_link }o--|| app_user : "created_by"
  role }o--|| tenant : "tenant_id"
  stock_move }o--|| company : "company_id"
  stock_move }o--|| voucher : "voucher_id"
  stock_move }o--|| item : "item_id"
  stock_move }o--|| godown : "godown_id"
  stock_move }o--|| trade_doc : "trade_doc_id"
  tds_entry }o--|| company : "company_id"
  tds_entry }o--|| voucher : "voucher_id"
  tds_entry }o--|| ledger : "party_ledger_id"
  tenant }o--|| app_user : "created_by"
  timesheet }o--|| voucher : "billed_voucher_id"
  timesheet }o--|| company : "company_id"
  timesheet }o--|| app_user : "user_id"
  trade_doc }o--|| company : "company_id"
  trade_doc }o--|| app_user : "approved_by"
  trade_doc }o--|| app_user : "created_by"
  trade_doc }o--|| ledger : "party_ledger_id"
  trade_doc }o--|| branch : "branch_id"
  trd_bid }o--|| trd_unit : "unit_id"
  trd_counterparty }o--|| company : "company_id"
  trd_counterparty }o--|| ledger : "ledger_id"
  trd_counterparty }o--|| trd_platform : "platform_id"
  trd_platform }o--|| company : "company_id"
  trd_platform }o--|| ledger : "bank_ledger_id"
  trd_setting }o--|| company : "company_id"
  trd_setting }o--|| ledger : "discount_ledger_id"
  trd_setting }o--|| ledger : "charges_ledger_id"
  trd_setting }o--|| ledger : "gst_ledger_id"
  trd_setting }o--|| ledger : "payable_ledger_id"
  trd_unit }o--|| company : "company_id"
  trd_unit }o--|| trd_platform : "platform_id"
  trd_unit }o--|| ledger : "party_ledger_id"
  trd_unit }o--|| voucher : "voucher_id"
  trd_unit }o--|| voucher : "paid_voucher_id"
  trd_unit }o--|| app_user : "created_by"
  trd_unit_bill }o--|| trd_unit : "unit_id"
  user_company }o--|| app_user : "user_id"
  user_company }o--|| company : "company_id"
  user_company }o--|| role : "role_id"
  voucher }o--|| company : "company_id"
  voucher }o--|| branch : "branch_id"
  voucher }o--|| gst_registration : "gst_registration_id"
  voucher }o--|| state : "place_of_supply"
  voucher }o--|| currency : "currency"
  voucher }o--|| app_user : "created_by"
  voucher }o--|| ledger : "party_ledger_id"
  voucher_item }o--|| voucher : "voucher_id"
  voucher_item }o--|| item : "item_id"
  voucher_item }o--|| godown : "godown_id"
  voucher_item }o--|| uqc : "uqc"
  voucher_item }o--|| trade_doc : "from_doc_id"
  voucher_line }o--|| voucher : "voucher_id"
  voucher_line }o--|| ledger : "ledger_id"
  voucher_line }o--|| currency : "fx_currency"
```

Links to tables in other areas: `access_profile`, `batch`, `beat`, `borrowing`, `hd_ticket`, `item_group`, `number_series`, `price_list`, `project`, `project_task`, `salesman`, `stock_doc`, `tds_cert`, `tds_challan`, `voucher_type`.

## account_group

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | yes |  |  |
| name | text | no |  |  |
| parent_id | uuid | yes | FK | `account_group.id` |
| nature | bpchar | no |  |  |
| affects_gross | bool | no |  |  |
| schedule3 | text | yes |  |  |
| is_fixed | bool | no |  |  |
| sort | int4 | no |  |  |

## app_session

Made in `006_auth.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| token_hash | text | no |  |  |
| user_id | uuid | no | FK | `app_user.id` |
| company_id | uuid | yes | FK | `company.id` |
| created_at | timestamptz | no |  |  |
| last_seen_at | timestamptz | no |  |  |
| expires_at | timestamptz | no |  |  |
| ip | text | yes |  |  |
| user_agent | text | yes |  |  |
| revoked_at | timestamptz | yes |  |  |

## app_user

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| tenant_id | uuid | no | FK | `tenant.id` |
| email | citext | no |  |  |
| name | text | no |  |  |
| phone | text | yes |  |  |
| password_hash | text | yes |  |  |
| status | text | no |  |  |
| failed_logins | int4 | no |  |  |
| last_login_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |
| password_changed_at | timestamptz | yes |  |  |
| console_role | text | yes |  |  |

## audit_log

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int8 | no | PK |  |
| at | timestamptz | no |  |  |
| tenant_id | uuid | yes |  |  |
| company_id | uuid | yes |  |  |
| user_id | uuid | yes |  |  |
| entity | text | no |  |  |
| entity_id | text | no |  |  |
| action | text | no |  |  |
| before | jsonb | yes |  |  |
| after | jsonb | yes |  |  |
| row_hash | bytea | yes |  |  |

## branch

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| state_code | bpchar | yes |  |  |
| gst_registration_id | uuid | yes | FK | `gst_registration.id` |
| address | jsonb | no |  |  |
| is_head_office | bool | no |  |  |

## ca_review_item

Made in `200_ca_review.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| key | text | yes |  |  |
| area | text | no |  |  |
| screen | text | yes |  |  |
| feature_id | text | yes |  |  |
| title | text | no |  |  |
| steps | text | no |  |  |
| expected | text | no |  |  |
| status | text | no |  |  |
| comment | text | yes |  |  |
| reviewed_by | uuid | yes | FK | `app_user.id` |
| reviewer | text | yes |  |  |
| reviewed_at | timestamptz | yes |  |  |
| history | jsonb | no |  |  |
| sort | int4 | no |  |  |
| built_in | bool | no |  |  |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## company

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| tenant_id | uuid | no | FK | `tenant.id` |
| name | text | no |  |  |
| legal_name | text | yes |  |  |
| constitution | text | no |  |  |
| industry | text | yes |  |  |
| sub_industry | text | yes |  |  |
| pan | text | yes |  |  |
| cin | text | yes |  |  |
| llpin | text | yes |  |  |
| state_code | bpchar | yes |  |  |
| address | jsonb | no |  |  |
| phone | text | yes |  |  |
| email | text | yes |  |  |
| base_currency | bpchar | no |  |  |
| fy_start_month | int4 | no |  |  |
| books_from | date | no |  |  |
| created_at | timestamptz | no |  |  |
| is_demo_source | bool | no |  |  |
| iec | text | yes |  |  |

## company_setting

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| key | text | no | PK | `setting_default.key` |
| value | jsonb | no |  |  |
| updated_at | timestamptz | no |  |  |
| updated_by | uuid | yes | FK | `app_user.id` |

## currency

Made in `002_reference.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| code | bpchar | no | PK |  |
| name | text | no |  |  |
| symbol | text | no |  |  |
| decimals | int4 | no |  |  |
| subunit | text | yes |  |  |

## fiscal_year

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| label | text | no |  |  |
| starts_on | date | no |  |  |
| ends_on | date | no |  |  |
| status | text | no |  |  |

## godown

Made in `004_items.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| branch_id | uuid | yes | FK | `branch.id` |
| parent_id | uuid | yes | FK | `godown.id` |
| name | text | no |  |  |
| is_wip | bool | no |  |  |
| is_rejected | bool | no |  |  |
| job_ledger_id | uuid | yes | FK | `ledger.id` |

## gst_rate

Made in `002_reference.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| rate | numeric | no | PK |  |
| valid_from | date | no | PK |  |
| valid_to | date | yes |  |  |
| label | text | no |  |  |
| note | text | yes |  |  |

## gst_registration

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| gstin | text | no |  |  |
| state_code | bpchar | no |  |  |
| reg_type | text | no |  |  |
| legal_name | text | yes |  |  |
| trade_name | text | yes |  |  |
| return_freq | text | no |  |  |
| einvoice_on | bool | no |  |  |
| valid_from | date | no |  |  |
| valid_to | date | yes |  |  |

## item

Made in `004_items.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| group_id | uuid | yes | FK | `item_group.id` |
| code | text | yes |  |  |
| name | text | no |  |  |
| is_service | bool | no |  |  |
| uqc | text | yes | FK | `uqc.code` |
| hsn | text | yes |  |  |
| valuation_method | text | no |  |  |
| sale_rate | numeric | yes |  |  |
| purchase_rate | numeric | yes |  |  |
| reorder_level | numeric | yes |  |  |
| batches_on | bool | no |  |  |
| serials_on | bool | no |  |  |
| is_active | bool | no |  |  |
| created_at | timestamptz | no |  |  |
| reorder_qty | numeric | yes |  |  |
| supplier_id | uuid | yes | FK | `ledger.id` |
| warranty_months | int4 | yes |  |  |
| itc_type | text | no |  |  |
| rcm | bool | no |  |  |
| min_margin | numeric | yes |  |  |
| is_kit | bool | no |  |  |
| lead_days | int4 | yes |  |  |

## ledger

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| group_id | uuid | yes | FK | `account_group.id` |
| system_code | text | yes |  |  |
| name | text | no |  |  |
| alias | text | yes |  |  |
| opening_balance | numeric | no |  |  |
| is_bill_wise | bool | no |  |  |
| credit_days | int4 | yes |  |  |
| credit_limit | numeric | yes |  |  |
| party_type | text | yes |  |  |
| gstin | text | yes |  |  |
| gst_treatment | text | yes |  |  |
| state_code | bpchar | yes | FK | `state.code` |
| pan | text | yes |  |  |
| tds_section | text | yes |  |  |
| currency | bpchar | yes | FK | `currency.code` |
| bank | jsonb | yes |  |  |
| contact | jsonb | no |  |  |
| cost_centres_on | bool | no |  |  |
| is_active | bool | no |  |  |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |
| msme_type | text | yes |  |  |
| udyam_no | text | yes |  |  |
| opening_fx | numeric | no |  |  |
| price_list_id | uuid | yes | FK | `price_list.id` |
| tcs_code | text | yes |  |  |
| interest_rate | numeric | yes |  |  |
| interest_grace | int4 | yes |  |  |
| salesman_id | uuid | yes | FK | `salesman.id` |
| beat_id | uuid | yes | FK | `beat.id` |
| msme_activity | text | yes |  |  |
| msme_checked_on | date | yes |  |  |
| beat_seq | int4 | yes |  |  |

## lns_application

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| lender | text | no |  |  |
| product | text | no |  |  |
| scheme | text | yes |  |  |
| amount | numeric | no |  |  |
| purpose | text | yes |  |  |
| status | text | no |  |  |
| submitted_on | date | yes |  |  |
| decided_on | date | yes |  |  |
| sanctioned | numeric | yes |  |  |
| rate | numeric | yes |  |  |
| tenure_months | int4 | yes |  |  |
| docs | jsonb | no |  |  |
| borrowing_id | uuid | yes | FK | `borrowing.id` |
| reason | text | yes |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## lns_claim

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| kind | text | no |  |  |
| scheme | text | no |  |  |
| authority | text | yes |  |  |
| ref_no | text | yes |  |  |
| borrowing_id | uuid | yes | FK | `borrowing.id` |
| asset_ledger_id | uuid | yes | FK | `ledger.id` |
| period_from | date | yes |  |  |
| period_to | date | yes |  |  |
| claimed | numeric | no |  |  |
| rate | numeric | yes |  |  |
| cap | numeric | yes |  |  |
| status | text | no |  |  |
| applied_on | date | yes |  |  |
| sanctioned_on | date | yes |  |  |
| sanctioned | numeric | yes |  |  |
| received | numeric | no |  |  |
| treatment | text | no |  |  |
| life_years | int4 | yes |  |  |
| released | numeric | no |  |  |
| lock_in_until | date | yes |  |  |
| sanction_voucher_id | uuid | yes | FK | `voucher.id` |
| adjust_voucher_id | uuid | yes | FK | `voucher.id` |
| reason | text | yes |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## lns_condition

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| claim_id | uuid | no | FK | `lns_claim.id` |
| what | text | no |  |  |
| due_on | date | no |  |  |
| every_months | int4 | yes |  |  |
| done_on | date | yes |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## lns_guarantee

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| borrowing_id | uuid | no | FK | `borrowing.id` |
| scheme | text | no |  |  |
| guarantee_no | text | yes |  |  |
| cover_pct | numeric | no |  |  |
| covered_amount | numeric | no |  |  |
| fee_pct | numeric | no |  |  |
| start_on | date | no |  |  |
| end_on | date | yes |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## lns_guarantee_fee

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| guarantee_id | uuid | no | FK | `lns_guarantee.id` |
| year_from | date | no |  |  |
| base | numeric | no |  |  |
| fee | numeric | no |  |  |
| gst | numeric | no |  |  |
| paid_on | date | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |

## lns_move

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| claim_id | uuid | no | FK | `lns_claim.id` |
| kind | text | no |  |  |
| date | date | no |  |  |
| amount | numeric | no |  |  |
| bank_ledger_id | uuid | yes | FK | `ledger.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## portal_link

Made in `084_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| token_hash | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| expires_on | date | no |  |  |
| revoked_at | timestamptz | yes |  |  |
| last_seen_at | timestamptz | yes |  |  |
| views | int4 | no |  |  |
| session | bool | no |  |  |

## push_vapid

Made in `250_phone_app.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int4 | no | PK |  |
| public_key | text | no |  |  |
| private_jwk | jsonb | no |  |  |
| created_at | timestamptz | no |  |  |

## role

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| tenant_id | uuid | yes | FK | `tenant.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| description | text | yes |  |  |
| permissions | jsonb | no |  |  |

## schema_migrations

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| file | text | no | PK |  |
| sha256 | text | no |  |  |
| applied_at | timestamptz | no |  |  |

## setting_default

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| key | text | no | PK |  |
| value | jsonb | no |  |  |
| section | text | no |  |  |
| label | text | no |  |  |
| help | text | yes |  |  |
| options | jsonb | yes |  |  |
| editable | bool | no |  |  |

## state

Made in `002_reference.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| code | bpchar | no | PK |  |
| name | text | no |  |  |
| short | text | yes |  |  |
| is_ut | bool | no |  |  |
| is_active | bool | no |  |  |

## stock_move

Made in `019_stock.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| line_no | int4 | yes |  |  |
| item_id | uuid | no | FK | `item.id` |
| godown_id | uuid | no | FK | `godown.id` |
| date | date | no |  |  |
| qty | numeric | no |  |  |
| value | numeric | yes |  |  |
| kind | text | no |  |  |
| created_at | timestamptz | no |  |  |
| trade_doc_id | uuid | yes | FK | `trade_doc.id` |
| stock_doc_id | uuid | yes | FK | `stock_doc.id` |
| batch_id | uuid | yes | FK | `batch.id` |
| landed | numeric | no |  |  |

## tds_entry

Made in `050_tds.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_id | uuid | no | FK | `voucher.id` |
| kind | text | no |  |  |
| party_ledger_id | uuid | no | FK | `ledger.id` |
| nature | text | no |  |  |
| pay_code | text | no |  |  |
| date | date | no |  |  |
| amount_paid | numeric | no |  |  |
| base | numeric | no |  |  |
| rate | numeric | no |  |  |
| tax | numeric | no |  |  |
| pan | text | yes |  |  |
| reason | text | no |  |  |
| cert_id | uuid | yes | FK | `tds_cert.id` |
| note | text | yes |  |  |
| cert_base | numeric | no |  |  |
| challan_id | uuid | yes | FK | `tds_challan.id` |

## tenant

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| name | text | no |  |  |
| kind | text | no |  |  |
| created_at | timestamptz | no |  |  |
| status | text | no |  |  |
| account_type | text | no |  |  |
| contact_name | text | yes |  |  |
| contact_email | text | yes |  |  |
| contact_phone | text | yes |  |  |
| city | text | yes |  |  |
| notes | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |

## timesheet

Made in `072_projects.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| project_id | uuid | yes | FK | `project.id` |
| task_id | uuid | yes | FK | `project_task.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| date | date | no |  |  |
| hours | numeric | no |  |  |
| note | text | yes |  |  |
| billable | bool | no |  |  |
| cost_rate | numeric | no |  |  |
| billed_voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |
| ticket_id | uuid | yes | FK | `hd_ticket.id` |
| activity | text | yes |  |  |

## trade_doc

Made in `020_orders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| number | text | no |  |  |
| date | date | no |  |  |
| party_ledger_id | uuid | no | FK | `ledger.id` |
| branch_id | uuid | yes | FK | `branch.id` |
| ref_no | text | yes |  |  |
| ref_date | date | yes |  |  |
| due_date | date | yes |  |  |
| status | text | no |  |  |
| approval | text | no |  |  |
| approved_by | uuid | yes | FK | `app_user.id` |
| approved_at | timestamptz | yes |  |  |
| narration | text | yes |  |  |
| doc | jsonb | yes |  |  |
| cancel_reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## trd_bid

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| unit_id | uuid | no | FK | `trd_unit.id` |
| financier | text | no |  |  |
| rate | numeric | no |  |  |
| fee | numeric | no |  |  |
| valid_to | date | yes |  |  |
| status | text | no |  |  |
| created_at | timestamptz | no |  |  |

## trd_counterparty

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| platform_id | uuid | no | FK | `trd_platform.id` |
| side | text | no |  |  |
| code | text | yes |  |  |
| limit_amount | numeric | yes |  |  |
| max_days | int4 | no |  |  |
| created_at | timestamptz | no |  |  |

## trd_platform

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| platform | text | no |  |  |
| role | text | no |  |  |
| reg_no | text | yes |  |  |
| registered_on | date | yes |  |  |
| bank_ledger_id | uuid | yes | FK | `ledger.id` |
| annual_fee | numeric | no |  |  |
| fee_pct | numeric | no |  |  |
| fee_min | numeric | no |  |  |
| renew_on | date | yes |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## trd_setting

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| discount_ledger_id | uuid | yes | FK | `ledger.id` |
| charges_ledger_id | uuid | yes | FK | `ledger.id` |
| gst_ledger_id | uuid | yes | FK | `ledger.id` |
| payable_ledger_id | uuid | yes | FK | `ledger.id` |
| gst_on_fee | numeric | no |  |  |
| mandate_turnover | numeric | no |  |  |
| updated_at | timestamptz | no |  |  |

## trd_unit

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| side | text | no |  |  |
| platform_id | uuid | no | FK | `trd_platform.id` |
| party_ledger_id | uuid | no | FK | `ledger.id` |
| platform_ref | text | yes |  |  |
| amount | numeric | no |  |  |
| invoice_date | date | no |  |  |
| due_date | date | no |  |  |
| status | text | no |  |  |
| uploaded_on | date | yes |  |  |
| accepted_on | date | yes |  |  |
| financed_on | date | yes |  |  |
| financier | text | yes |  |  |
| rate | numeric | yes |  |  |
| discount | numeric | no |  |  |
| charges | numeric | no |  |  |
| charges_gst | numeric | no |  |  |
| net | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| paid_voucher_id | uuid | yes | FK | `voucher.id` |
| settled_on | date | yes |  |  |
| reason | text | yes |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## trd_unit_bill

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| unit_id | uuid | no | PK | `trd_unit.id` |
| bill_name | text | no | PK |  |
| bill_date | date | yes |  |  |
| amount | numeric | no |  |  |

## uqc

Made in `002_reference.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| code | text | no | PK |  |
| name | text | no |  |  |
| kind | text | no |  |  |

## user_company

Made in `001_platform.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| user_id | uuid | no | PK | `app_user.id` |
| company_id | uuid | no | PK | `company.id` |
| role_id | uuid | no | FK | `role.id` |
| profile_id | uuid | yes | FK | `access_profile.id` |
| access_to | date | yes |  |  |
| back_days | int4 | yes |  |  |

## voucher

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_type_id | uuid | no | FK | `voucher_type.id` |
| number | text | yes |  |  |
| series_id | uuid | yes | FK | `number_series.id` |
| date | date | no |  |  |
| branch_id | uuid | yes | FK | `branch.id` |
| gst_registration_id | uuid | yes | FK | `gst_registration.id` |
| party_ledger_id | uuid | yes | FK | `ledger.id` |
| ref_no | text | yes |  |  |
| ref_date | date | yes |  |  |
| place_of_supply | bpchar | yes | FK | `state.code` |
| narration | text | yes |  |  |
| status | text | no |  |  |
| is_optional | bool | no |  |  |
| is_postdated | bool | no |  |  |
| reverse_on | date | yes |  |  |
| currency | bpchar | yes | FK | `currency.code` |
| fx_rate | numeric | yes |  |  |
| source | jsonb | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |
| doc | jsonb | yes |  |  |
| salesman_id | uuid | yes | FK | `salesman.id` |

## voucher_item

Made in `019_stock.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| voucher_id | uuid | no | PK | `voucher.id` |
| line_no | int4 | no | PK |  |
| item_id | uuid | no | FK | `item.id` |
| description | text | yes |  |  |
| hsn | text | yes |  |  |
| godown_id | uuid | yes | FK | `godown.id` |
| qty | numeric | no |  |  |
| uqc | text | no | FK | `uqc.code` |
| factor | numeric | no |  |  |
| rate | numeric | no |  |  |
| discount_pct | numeric | no |  |  |
| taxable | numeric | no |  |  |
| gst_rate | numeric | no |  |  |
| cgst | numeric | no |  |  |
| sgst | numeric | no |  |  |
| igst | numeric | no |  |  |
| cess | numeric | no |  |  |
| from_doc_id | uuid | yes | FK | `trade_doc.id` |
| from_line_no | int4 | yes |  |  |
| charge_share | numeric | no |  |  |
| itc | text | no |  |  |
| rcm | bool | no |  |  |

## voucher_line

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| voucher_id | uuid | no | FK | `voucher.id` |
| line_no | int4 | no |  |  |
| ledger_id | uuid | no | FK | `ledger.id` |
| dr | numeric | no |  |  |
| cr | numeric | no |  |  |
| narration | text | yes |  |  |
| bank_date | date | yes |  |  |
| fx_currency | bpchar | yes | FK | `currency.code` |
| fx_amount | numeric | yes |  |  |
| fx_rate | numeric | yes |  |  |

<a id="er-accounting"></a>

# 1.1 Accounting

```mermaid
erDiagram
  bank_instrument {
    uuid voucher_line_id PK
  }
  bank_statement_line {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid matched_line_id FK
    uuid imported_by FK
  }
  bill_ref {
    uuid id PK
    uuid voucher_line_id FK
  }
  budget {
    uuid id PK
    uuid company_id FK
    uuid fiscal_year_id FK
    uuid created_by FK
  }
  budget_line {
    uuid budget_id FK
    uuid ledger_id FK
    uuid group_id FK
  }
  cost_allocation {
    uuid voucher_line_id PK
    uuid cost_centre_id PK
  }
  cost_category {
    uuid id PK
    uuid company_id FK
  }
  cost_centre {
    uuid id PK
    uuid company_id FK
    uuid category_id FK
    uuid parent_id FK
    uuid customer_ledger_id FK
  }
  currency_rate {
    uuid company_id PK
    bpchar currency PK
    date on_date PK
    uuid updated_by FK
  }
  epay_batch {
    uuid id PK
    uuid company_id FK
    uuid bank_ledger_id FK
    uuid created_by FK
  }
  epay_item {
    uuid id PK
    uuid company_id FK
    uuid batch_id FK
    uuid voucher_id FK
    uuid party_ledger_id FK
  }
  group_template {
    text code PK
    text parent_code FK
  }
  number_counter {
    uuid series_id PK
    uuid fiscal_year_id PK
  }
  number_series {
    uuid id PK
    uuid company_id FK
    uuid voucher_type_id FK
    uuid branch_id FK
    uuid gst_registration_id FK
  }
  party_reminder {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid created_by FK
  }
  recurring_journal {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  recurring_journal_run {
    uuid journal_id FK
    uuid voucher_id FK
  }
  voucher_template {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  voucher_type {
    uuid id PK
    uuid company_id FK
    text base_type FK
  }
  voucher_type_template {
    text code PK
  }
  budget_line }o--|| budget : "budget_id"
  cost_allocation }o--|| cost_centre : "cost_centre_id"
  cost_centre }o--|| cost_category : "category_id"
  cost_centre }o--|| cost_centre : "parent_id"
  epay_item }o--|| epay_batch : "batch_id"
  group_template }o--|| group_template : "parent_code"
  number_counter }o--|| number_series : "series_id"
  number_series }o--|| voucher_type : "voucher_type_id"
  recurring_journal_run }o--|| recurring_journal : "journal_id"
  voucher_type }o--|| voucher_type_template : "base_type"
```

Links to tables in other areas: `account_group`, `app_user`, `branch`, `company`, `currency`, `fiscal_year`, `gst_registration`, `ledger`, `voucher`, `voucher_line`.

## bank_instrument

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| voucher_line_id | uuid | no | PK | `voucher_line.id` |
| mode | text | no |  |  |
| instrument_no | text | yes |  |  |
| instrument_date | date | yes |  |  |
| favouring | text | yes |  |  |
| bank_date | date | yes |  |  |

## bank_statement_line

Made in `011_bank.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| txn_date | date | no |  |  |
| description | text | no |  |  |
| ref | text | yes |  |  |
| withdrawal | numeric | no |  |  |
| deposit | numeric | no |  |  |
| balance | numeric | yes |  |  |
| matched_line_id | uuid | yes | FK | `voucher_line.id` |
| fingerprint | text | no |  |  |
| imported_by | uuid | yes | FK | `app_user.id` |
| imported_at | timestamptz | no |  |  |

## bill_ref

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| voucher_line_id | uuid | no | FK | `voucher_line.id` |
| ref_type | text | no |  |  |
| bill_name | text | no |  |  |
| due_date | date | yes |  |  |
| amount | numeric | no |  |  |
| fx_amount | numeric | yes |  |  |

## budget

Made in `061_budget.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| fiscal_year_id | uuid | no | FK | `fiscal_year.id` |
| name | text | no |  |  |
| note | text | yes |  |  |
| is_active | bool | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## budget_line

Made in `061_budget.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| budget_id | uuid | no | FK | `budget.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| group_id | uuid | yes | FK | `account_group.id` |
| month | text | no |  |  |
| amount | numeric | no |  |  |

## cost_allocation

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| voucher_line_id | uuid | no | PK | `voucher_line.id` |
| cost_centre_id | uuid | no | PK | `cost_centre.id` |
| amount | numeric | no |  |  |

## cost_category

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| for_revenue | bool | no |  |  |
| for_other | bool | no |  |  |

## cost_centre

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| category_id | uuid | yes | FK | `cost_category.id` |
| parent_id | uuid | yes | FK | `cost_centre.id` |
| name | text | no |  |  |
| is_job | bool | no |  |  |
| job_status | text | no |  |  |
| job_budget | numeric | yes |  |  |
| job_value | numeric | yes |  |  |
| customer_ledger_id | uuid | yes | FK | `ledger.id` |
| starts_on | date | yes |  |  |
| closed_on | date | yes |  |  |
| notes | text | yes |  |  |

## currency_rate

Made in `016_multi_currency.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| currency | bpchar | no | PK | `currency.code` |
| on_date | date | no | PK |  |
| rate | numeric | no |  |  |
| updated_by | uuid | yes | FK | `app_user.id` |
| updated_at | timestamptz | no |  |  |

## epay_batch

Made in `082_epayments.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| bank_ledger_id | uuid | no | FK | `ledger.id` |
| format | text | no |  |  |
| status | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| sent_at | timestamptz | yes |  |  |

## epay_item

Made in `082_epayments.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| batch_id | uuid | no | FK | `epay_batch.id` |
| voucher_id | uuid | no | FK | `voucher.id` |
| party_ledger_id | uuid | yes | FK | `ledger.id` |
| mode | text | no |  |  |
| amount | numeric | no |  |  |
| beneficiary | text | no |  |  |
| acno | text | no |  |  |
| ifsc | text | no |  |  |
| status | text | no |  |  |
| utr | text | yes |  |  |
| reason | text | yes |  |  |
| settled_on | date | yes |  |  |

## group_template

Made in `002_reference.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| code | text | no | PK |  |
| name | text | no |  |  |
| parent_code | text | yes | FK | `group_template.code` |
| nature | bpchar | no |  |  |
| affects_gross | bool | no |  |  |
| schedule3 | text | yes |  |  |
| sort | int4 | no |  |  |

## number_counter

Made in `014_series_per_year.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| series_id | uuid | no | PK | `number_series.id` |
| fiscal_year_id | uuid | no | PK | `fiscal_year.id` |
| next_no | int4 | no |  |  |

## number_series

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_type_id | uuid | no | FK | `voucher_type.id` |
| branch_id | uuid | yes | FK | `branch.id` |
| gst_registration_id | uuid | yes | FK | `gst_registration.id` |
| prefix | text | no |  |  |
| suffix | text | no |  |  |
| pad | int4 | no |  |  |
| next_no | int4 | no |  |  |
| reset_yearly | bool | no |  |  |
| is_default | bool | no |  |  |

## party_reminder

Made in `017_reminders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| reminded_on | date | no |  |  |
| channel | text | no |  |  |
| level | int4 | no |  |  |
| amount | numeric | no |  |  |
| note | text | yes |  |  |
| next_on | date | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## recurring_journal

Made in `062_recurring_journal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| kind | text | no |  |  |
| template | jsonb | no |  |  |
| frequency | text | no |  |  |
| day | int4 | no |  |  |
| start_date | date | no |  |  |
| end_date | date | yes |  |  |
| next_date | date | yes |  |  |
| total_runs | int4 | yes |  |  |
| runs_done | int4 | no |  |  |
| status | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## recurring_journal_run

Made in `062_recurring_journal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| journal_id | uuid | no | FK | `recurring_journal.id` |
| for_date | date | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| error | text | yes |  |  |
| run_at | timestamptz | no |  |  |

## voucher_template

Made in `063_voucher_template.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| base_type | text | no |  |  |
| lines | jsonb | no |  |  |
| narration | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## voucher_type

Made in `003_accounting.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| base_type | text | no | FK | `voucher_type_template.code` |
| name | text | no |  |  |
| shortcut | text | yes |  |  |
| affects_books | bool | no |  |  |
| is_active | bool | no |  |  |

## voucher_type_template

Made in `002_reference.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| code | text | no | PK |  |
| name | text | no |  |  |
| shortcut | text | yes |  |  |
| prefix | text | no |  |  |
| affects_books | bool | no |  |  |
| sort | int4 | no |  |  |

<a id="er-gst-compliance"></a>

# 1.2 GST compliance

```mermaid
erDiagram
  einvoice {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  ewaybill {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid trade_doc_id FK
    uuid created_by FK
  }
  gst_notice {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  gst_notice_step {
    uuid id PK
    uuid notice_id FK
    uuid created_by FK
  }
  gst_pmt06 {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  gst_setoff {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  gstr2b {
    uuid id PK
    uuid company_id FK
    uuid uploaded_by FK
  }
  ims_action {
    uuid id PK
    uuid company_id FK
    uuid updated_by FK
  }
  gst_notice_step }o--|| gst_notice : "notice_id"
```

Links to tables in other areas: `app_user`, `company`, `trade_doc`, `voucher`.

## einvoice

Made in `046_einvoice.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_id | uuid | no | FK | `voucher.id` |
| mode | text | no |  |  |
| irn | text | no |  |  |
| ack_no | text | no |  |  |
| ack_dt | timestamptz | no |  |  |
| signed_qr | text | no |  |  |
| payload | jsonb | no |  |  |
| status | text | no |  |  |
| cancel_reason | text | yes |  |  |
| cancel_remark | text | yes |  |  |
| cancelled_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |

## ewaybill

Made in `048_ewaybill.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| trade_doc_id | uuid | yes | FK | `trade_doc.id` |
| mode | text | no |  |  |
| ewb_no | text | no |  |  |
| generated_at | timestamptz | no |  |  |
| valid_until | timestamptz | yes |  |  |
| distance_km | int4 | no |  |  |
| odc | bool | no |  |  |
| trans_mode | text | no |  |  |
| vehicle_no | text | yes |  |  |
| transporter_id | text | yes |  |  |
| transporter_name | text | yes |  |  |
| trans_doc_no | text | yes |  |  |
| trans_doc_dt | date | yes |  |  |
| payload | jsonb | no |  |  |
| history | jsonb | no |  |  |
| status | text | no |  |  |
| cancel_reason | text | yes |  |  |
| cancel_remark | text | yes |  |  |
| cancelled_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |

## gst_notice

Made in `049_gst_notice.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| gstin | text | no |  |  |
| form | text | no |  |  |
| ref_no | text | no |  |  |
| issued_on | date | no |  |  |
| received_on | date | yes |  |  |
| section | text | yes |  |  |
| period_from | date | yes |  |  |
| period_to | date | yes |  |  |
| subject | text | no |  |  |
| tax | numeric | no |  |  |
| interest | numeric | no |  |  |
| penalty | numeric | no |  |  |
| due_on | date | no |  |  |
| status | text | no |  |  |
| owner_name | text | yes |  |  |
| outcome | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## gst_notice_step

Made in `049_gst_notice.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| notice_id | uuid | no | FK | `gst_notice.id` |
| kind | text | no |  |  |
| on_date | date | no |  |  |
| ref_no | text | yes |  |  |
| text | text | yes |  |  |
| amount | numeric | yes |  |  |
| next_date | date | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## gst_pmt06

Made in `044_qrmp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| gstin | text | no |  |  |
| period | text | no |  |  |
| method | text | no |  |  |
| igst | numeric | no |  |  |
| cgst | numeric | no |  |  |
| sgst | numeric | no |  |  |
| cess | numeric | no |  |  |
| voucher_id | uuid | no | FK | `voucher.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## gst_setoff

Made in `039_gst_setoff.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| gstin | text | no |  |  |
| period | text | no |  |  |
| voucher_id | uuid | no | FK | `voucher.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## gstr2b

Made in `040_gstr2b.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| gstin | text | no |  |  |
| period | text | no |  |  |
| docs | jsonb | no |  |  |
| file_name | text | yes |  |  |
| uploaded_by | uuid | yes | FK | `app_user.id` |
| uploaded_at | timestamptz | no |  |  |

## ims_action

Made in `045_ims.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| gstin | text | no |  |  |
| doc_key | text | no |  |  |
| period | text | no |  |  |
| action | text | no |  |  |
| reason | text | yes |  |  |
| updated_by | uuid | yes | FK | `app_user.id` |
| updated_at | timestamptz | no |  |  |

<a id="er-tds-tcs"></a>

# 1.3 TDS/TCS

```mermaid
erDiagram
  tds_cert {
    uuid id PK
    uuid company_id FK
    uuid party_ledger_id FK
  }
  tds_challan {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
```

Links to tables in other areas: `app_user`, `company`, `ledger`, `voucher`.

## tds_cert

Made in `050_tds.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| party_ledger_id | uuid | no | FK | `ledger.id` |
| nature | text | no |  |  |
| cert_no | text | no |  |  |
| rate | numeric | no |  |  |
| valid_from | date | no |  |  |
| valid_to | date | no |  |  |
| limit_amount | numeric | no |  |  |
| created_at | timestamptz | no |  |  |

## tds_challan

Made in `052_tds_challan.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| month | text | no |  |  |
| paid_on | date | no |  |  |
| bsr_code | text | no |  |  |
| challan_no | text | no |  |  |
| tax | numeric | no |  |  |
| interest | numeric | no |  |  |
| fee | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

<a id="er-fixed-assets"></a>

# 1.4 Fixed assets

```mermaid
erDiagram
  asset {
    uuid id PK
    uuid company_id FK
    uuid class_id FK
    uuid branch_id FK
    uuid cost_centre_id FK
    uuid custodian_id FK
    uuid voucher_id FK
    uuid disposal_voucher_id FK
  }
  asset_class {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid acc_ledger_id FK
  }
  asset_move {
    uuid id PK
    uuid asset_id FK
    uuid from_custodian FK
    uuid to_custodian FK
    uuid created_by FK
  }
  depreciation_run {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  it_block_opening {
    uuid company_id PK
    numeric rate PK
    date year_start PK
  }
  asset }o--|| asset_class : "class_id"
  asset_move }o--|| asset : "asset_id"
```

Links to tables in other areas: `app_user`, `branch`, `company`, `cost_centre`, `employee`, `ledger`, `voucher`.

## asset

Made in `094_fixed_assets.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| class_id | uuid | no | FK | `asset_class.id` |
| location | text | yes |  |  |
| branch_id | uuid | yes | FK | `branch.id` |
| cost_centre_id | uuid | yes | FK | `cost_centre.id` |
| custodian_id | uuid | yes | FK | `employee.id` |
| serial_no | text | yes |  |  |
| supplier | text | yes |  |  |
| bought_on | date | no |  |  |
| put_to_use | date | no |  |  |
| cost | numeric | no |  |  |
| residual | numeric | no |  |  |
| life_years | numeric | yes |  |  |
| opening_dep | numeric | no |  |  |
| disposal_dep | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| status | text | no |  |  |
| disposed_on | date | yes |  |  |
| sale_value | numeric | yes |  |  |
| disposal_voucher_id | uuid | yes | FK | `voucher.id` |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## asset_class

Made in `094_fixed_assets.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| life_years | numeric | yes |  |  |
| method | text | no |  |  |
| residual_pct | numeric | no |  |  |
| it_rate | numeric | yes |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| acc_ledger_id | uuid | yes | FK | `ledger.id` |
| sort | int4 | no |  |  |

## asset_move

Made in `094_fixed_assets.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| asset_id | uuid | no | FK | `asset.id` |
| date | date | no |  |  |
| from_location | text | yes |  |  |
| to_location | text | yes |  |  |
| from_custodian | uuid | yes | FK | `employee.id` |
| to_custodian | uuid | yes | FK | `employee.id` |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## depreciation_run

Made in `094_fixed_assets.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| date_from | date | no |  |  |
| date_to | date | no |  |  |
| amount | numeric | no |  |  |
| lines | jsonb | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| status | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## it_block_opening

Made in `094_fixed_assets.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| rate | numeric | no | PK |  |
| year_start | date | no | PK |  |
| wdv | numeric | no |  |  |

<a id="er-bank-feeds-and-upi"></a>

# 1.5 Bank feeds and UPI

```mermaid
erDiagram
  bfu_connection {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid created_by FK
  }
  bfu_consent {
    uuid id PK
    uuid company_id FK
    uuid connection_id FK
    uuid created_by FK
  }
  bfu_line {
    uuid statement_line_id PK
    uuid company_id FK
    uuid sync_id FK
    uuid rule_id FK
  }
  bfu_rule {
    uuid id PK
    uuid company_id FK
    uuid bank_ledger_id FK
    uuid target_ledger_id FK
  }
  bfu_setting {
    uuid company_id PK
    uuid clearing_ledger_id FK
    uuid fee_ledger_id FK
  }
  bfu_settlement {
    uuid id PK
    uuid company_id FK
    uuid bank_ledger_id FK
    uuid voucher_id FK
    uuid statement_line_id FK
    uuid created_by FK
  }
  bfu_settlement_line {
    uuid id PK
    uuid settlement_id FK
  }
  bfu_sync {
    uuid id PK
    uuid company_id FK
    uuid connection_id FK
    uuid created_by FK
  }
  bfu_vpa {
    uuid id PK
    uuid company_id FK
    uuid bank_ledger_id FK
    uuid party_ledger_id FK
  }
  bfu_consent }o--|| bfu_connection : "connection_id"
  bfu_line }o--|| bfu_sync : "sync_id"
  bfu_line }o--|| bfu_rule : "rule_id"
  bfu_settlement_line }o--|| bfu_settlement : "settlement_id"
  bfu_sync }o--|| bfu_connection : "connection_id"
```

Links to tables in other areas: `app_user`, `bank_statement_line`, `company`, `ledger`, `voucher`.

## bfu_connection

Made in `1450_bank_feeds_upi.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| method | text | no |  |  |
| bank_code | text | yes |  |  |
| account_mask | text | yes |  |  |
| aa_handle | text | yes |  |  |
| status | text | no |  |  |
| low_balance | numeric | yes |  |  |
| large_debit | numeric | yes |  |  |
| last_sync_at | timestamptz | yes |  |  |
| last_balance | numeric | yes |  |  |
| last_balance_on | date | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## bfu_consent

Made in `1450_bank_feeds_upi.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| connection_id | uuid | no | FK | `bfu_connection.id` |
| aa_name | text | no |  |  |
| handle | text | yes |  |  |
| purpose | text | no |  |  |
| fi_from | date | no |  |  |
| fi_to | date | yes |  |  |
| frequency | text | no |  |  |
| expires_on | date | no |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## bfu_line

Made in `1450_bank_feeds_upi.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| statement_line_id | uuid | no | PK | `bank_statement_line.id` |
| company_id | uuid | no | FK | `company.id` |
| sync_id | uuid | yes | FK | `bfu_sync.id` |
| mode | text | yes |  |  |
| utr | text | yes |  |  |
| vpa | text | yes |  |  |
| party_name | text | yes |  |  |
| txn_id | text | yes |  |  |
| rule_id | uuid | yes | FK | `bfu_rule.id` |
| how | text | yes |  |  |

## bfu_rule

Made in `1450_bank_feeds_upi.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| priority | int4 | no |  |  |
| bank_ledger_id | uuid | yes | FK | `ledger.id` |
| side | text | no |  |  |
| op | text | no |  |  |
| value | text | no |  |  |
| mode | text | yes |  |  |
| amount_min | numeric | yes |  |  |
| amount_max | numeric | yes |  |  |
| target_ledger_id | uuid | no | FK | `ledger.id` |
| narration | text | yes |  |  |
| auto_post | bool | no |  |  |
| active | bool | no |  |  |
| hits | int4 | no |  |  |
| last_hit | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## bfu_setting

Made in `1450_bank_feeds_upi.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| auto_match | bool | no |  |  |
| auto_upi | bool | no |  |  |
| learn_vpa | bool | no |  |  |
| clearing_ledger_id | uuid | yes | FK | `ledger.id` |
| fee_ledger_id | uuid | yes | FK | `ledger.id` |
| updated_at | timestamptz | no |  |  |

## bfu_settlement

Made in `1450_bank_feeds_upi.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| provider | text | no |  |  |
| settlement_id | text | no |  |  |
| settled_on | date | no |  |  |
| bank_ledger_id | uuid | no | FK | `ledger.id` |
| utr | text | yes |  |  |
| gross | numeric | no |  |  |
| fee | numeric | no |  |  |
| tax | numeric | no |  |  |
| refunds | numeric | no |  |  |
| net | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| statement_line_id | uuid | yes | FK | `bank_statement_line.id` |
| status | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## bfu_settlement_line

Made in `1450_bank_feeds_upi.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| settlement_id | uuid | no | FK | `bfu_settlement.id` |
| payment_id | text | no |  |  |
| kind | text | no |  |  |
| method | text | yes |  |  |
| paid_on | date | yes |  |  |
| customer | text | yes |  |  |
| invoice_ref | text | yes |  |  |
| gross | numeric | no |  |  |
| fee | numeric | no |  |  |
| tax | numeric | no |  |  |
| net | numeric | no |  |  |

## bfu_sync

Made in `1450_bank_feeds_upi.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| connection_id | uuid | no | FK | `bfu_connection.id` |
| source | text | no |  |  |
| format | text | yes |  |  |
| file_name | text | yes |  |  |
| lines | int4 | no |  |  |
| added | int4 | no |  |  |
| duplicates | int4 | no |  |  |
| from_date | date | yes |  |  |
| to_date | date | yes |  |  |
| opening | numeric | yes |  |  |
| closing | numeric | yes |  |  |
| balance_ok | bool | yes |  |  |
| breaks | jsonb | no |  |  |
| auto_posted | int4 | no |  |  |
| auto_matched | int4 | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## bfu_vpa

Made in `1450_bank_feeds_upi.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vpa | text | no |  |  |
| own | bool | no |  |  |
| bank_ledger_id | uuid | yes | FK | `ledger.id` |
| party_ledger_id | uuid | yes | FK | `ledger.id` |
| label | text | yes |  |  |
| source | text | no |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-licences-and-renewals"></a>

# 2.1 Licences and renewals

```mermaid
erDiagram
  lic_file {
    uuid id PK
    uuid company_id FK
    uuid licence_id FK
    uuid renewal_id FK
    uuid inspection_id FK
    uuid uploaded_by FK
  }
  lic_inspection {
    uuid id PK
    uuid company_id FK
    uuid licence_id FK
    uuid paid_from_ledger_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  lic_licence {
    uuid id PK
    uuid company_id FK
    uuid branch_id FK
    uuid owner_id FK
    uuid backup_id FK
    uuid created_by FK
  }
  lic_obligation {
    uuid id PK
    uuid company_id FK
    uuid licence_id FK
  }
  lic_obligation_done {
    uuid obligation_id PK
    date due PK
    uuid done_by FK
  }
  lic_period {
    uuid id PK
    uuid licence_id FK
    uuid renewal_id FK
  }
  lic_reminder {
    uuid id PK
    uuid company_id FK
    uuid licence_id FK
  }
  lic_renewal {
    uuid id PK
    uuid company_id FK
    uuid licence_id FK
    uuid paid_from_ledger_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  lic_setting {
    uuid company_id PK
    uuid escalate_to FK
    uuid fee_ledger_id FK
  }
  lic_type {
    uuid id PK
    uuid company_id FK
  }
  lic_file }o--|| lic_licence : "licence_id"
  lic_file }o--|| lic_renewal : "renewal_id"
  lic_file }o--|| lic_inspection : "inspection_id"
  lic_inspection }o--|| lic_licence : "licence_id"
  lic_obligation }o--|| lic_licence : "licence_id"
  lic_obligation_done }o--|| lic_obligation : "obligation_id"
  lic_period }o--|| lic_licence : "licence_id"
  lic_period }o--|| lic_renewal : "renewal_id"
  lic_reminder }o--|| lic_licence : "licence_id"
  lic_renewal }o--|| lic_licence : "licence_id"
```

Links to tables in other areas: `app_user`, `branch`, `company`, `ledger`, `voucher`.

## lic_file

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| licence_id | uuid | no | FK | `lic_licence.id` |
| renewal_id | uuid | yes | FK | `lic_renewal.id` |
| inspection_id | uuid | yes | FK | `lic_inspection.id` |
| kind | text | no |  |  |
| name | text | no |  |  |
| mime | text | no |  |  |
| data | bytea | no |  |  |
| size | int4 | no |  |  |
| uploaded_by | uuid | yes | FK | `app_user.id` |
| uploaded_at | timestamptz | no |  |  |

## lic_inspection

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| licence_id | uuid | yes | FK | `lic_licence.id` |
| number | text | no |  |  |
| kind | text | no |  |  |
| authority | text | yes |  |  |
| ref_no | text | yes |  |  |
| date | date | no |  |  |
| subject | text | no |  |  |
| reply_due | date | yes |  |  |
| status | text | no |  |  |
| action | text | yes |  |  |
| replied_on | date | yes |  |  |
| penalty | numeric | no |  |  |
| paid_from_ledger_id | uuid | yes | FK | `ledger.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## lic_licence

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| type_code | text | no |  |  |
| title | text | no |  |  |
| number | text | yes |  |  |
| authority | text | yes |  |  |
| site | text | yes |  |  |
| branch_id | uuid | yes | FK | `branch.id` |
| issued_on | date | yes |  |  |
| valid_from | date | yes |  |  |
| valid_to | date | yes |  |  |
| lead_days | int4 | no |  |  |
| owner_id | uuid | yes | FK | `app_user.id` |
| backup_id | uuid | yes | FK | `app_user.id` |
| capacity | text | yes |  |  |
| conditions | text | yes |  |  |
| portal | text | yes |  |  |
| status | text | no |  |  |
| closed_on | date | yes |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## lic_obligation

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| licence_id | uuid | no | FK | `lic_licence.id` |
| kind | text | no |  |  |
| title | text | no |  |  |
| form | text | yes |  |  |
| freq | text | no |  |  |
| due_rule | text | no |  |  |
| active | bool | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## lic_obligation_done

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| obligation_id | uuid | no | PK | `lic_obligation.id` |
| due | date | no | PK |  |
| done_on | date | no |  |  |
| ref | text | yes |  |  |
| done_by | uuid | yes | FK | `app_user.id` |

## lic_period

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| licence_id | uuid | no | FK | `lic_licence.id` |
| number | text | yes |  |  |
| valid_from | date | yes |  |  |
| valid_to | date | yes |  |  |
| renewal_id | uuid | yes | FK | `lic_renewal.id` |
| closed_at | timestamptz | no |  |  |

## lic_reminder

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| licence_id | uuid | no | FK | `lic_licence.id` |
| valid_to | date | no |  |  |
| step | int4 | no |  |  |
| channel | text | no |  |  |
| sent_to | text | yes |  |  |
| error | text | yes |  |  |
| at | timestamptz | no |  |  |

## lic_renewal

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| licence_id | uuid | no | FK | `lic_licence.id` |
| number | text | no |  |  |
| kind | text | no |  |  |
| status | text | no |  |  |
| docs_done | text[] | no |  |  |
| applied_on | date | yes |  |  |
| app_ref | text | yes |  |  |
| inspection_on | date | yes |  |  |
| approved_on | date | yes |  |  |
| new_number | text | yes |  |  |
| new_from | date | yes |  |  |
| new_to | date | yes |  |  |
| fee | numeric | no |  |  |
| late_fee | numeric | no |  |  |
| paid_on | date | yes |  |  |
| paid_from_ledger_id | uuid | yes | FK | `ledger.id` |
| prepaid | bool | no |  |  |
| amortised | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## lic_setting

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| auto_remind | bool | no |  |  |
| steps | int4[] | no |  |  |
| escalate_to | uuid | yes | FK | `app_user.id` |
| fee_ledger_id | uuid | yes | FK | `ledger.id` |
| updated_at | timestamptz | no |  |  |

## lic_type

Made in `1300_licences.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| category | text | no |  |  |
| authority | text | yes |  |  |
| law | text | yes |  |  |
| validity_months | int4 | yes |  |  |
| lead_days | int4 | no |  |  |
| docs | text[] | no |  |  |
| returns | jsonb | no |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-labour-law-compliance"></a>

# 2.2 Labour law compliance

```mermaid
erDiagram
  lab_accident {
    uuid id PK
    uuid company_id FK
    uuid establishment_id FK
    uuid employee_id FK
  }
  lab_bonus {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  lab_contract_month {
    uuid id PK
    uuid company_id FK
    uuid contractor_id FK
  }
  lab_contract_worker {
    uuid id PK
    uuid company_id FK
    uuid contractor_id FK
  }
  lab_contractor {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid establishment_id FK
  }
  lab_establishment {
    uuid id PK
    uuid company_id FK
    uuid branch_id FK
    bpchar state_code FK
  }
  lab_filing {
    uuid company_id PK
    text key PK
  }
  lab_inspection {
    uuid id PK
    uuid company_id FK
    uuid establishment_id FK
  }
  lab_maternity {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
  }
  lab_min_wage {
    uuid id PK
    uuid company_id FK
    bpchar state_code FK
  }
  lab_profile {
    uuid employee_id PK
    uuid company_id FK
    uuid establishment_id FK
  }
  lab_settings {
    uuid company_id PK
  }
  lab_accident }o--|| lab_establishment : "establishment_id"
  lab_contract_month }o--|| lab_contractor : "contractor_id"
  lab_contract_worker }o--|| lab_contractor : "contractor_id"
  lab_contractor }o--|| lab_establishment : "establishment_id"
  lab_inspection }o--|| lab_establishment : "establishment_id"
  lab_profile }o--|| lab_establishment : "establishment_id"
```

Links to tables in other areas: `app_user`, `branch`, `company`, `employee`, `ledger`, `state`.

## lab_accident

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| establishment_id | uuid | yes | FK | `lab_establishment.id` |
| employee_id | uuid | yes | FK | `employee.id` |
| person | text | no |  |  |
| person_kind | text | no |  |  |
| occurred_at | timestamptz | no |  |  |
| kind | text | no |  |  |
| place | text | yes |  |  |
| what | text | no |  |  |
| days_lost | int4 | no |  |  |
| reported_on | date | yes |  |  |
| report_ref | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## lab_bonus

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| fy | text | no |  |  |
| pct | numeric | no |  |  |
| status | text | no |  |  |
| lines | jsonb | no |  |  |
| total | numeric | no |  |  |
| paid_on | date | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## lab_contract_month

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| contractor_id | uuid | no | FK | `lab_contractor.id` |
| month | text | no |  |  |
| workers | int4 | no |  |  |
| mandays | numeric | no |  |  |
| wages_due | numeric | no |  |  |
| wages_paid | numeric | no |  |  |
| paid_on | date | yes |  |  |
| pf_ref | text | yes |  |  |
| esi_ref | text | yes |  |  |
| principal_paid | numeric | no |  |  |
| note | text | yes |  |  |

## lab_contract_worker

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| contractor_id | uuid | no | FK | `lab_contractor.id` |
| name | text | no |  |  |
| relative | text | yes |  |  |
| gender | text | yes |  |  |
| skill | text | no |  |  |
| uan | text | yes |  |  |
| esic_no | text | yes |  |  |
| monthly_wage | numeric | no |  |  |
| from_date | date | no |  |  |
| to_date | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## lab_contractor

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| pan | text | yes |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| establishment_id | uuid | yes | FK | `lab_establishment.id` |
| work | text | no |  |  |
| max_workers | int4 | no |  |  |
| licence_no | text | yes |  |  |
| licence_valid_to | date | yes |  |  |
| pf_code | text | yes |  |  |
| esic_code | text | yes |  |  |
| start_on | date | yes |  |  |
| end_on | date | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## lab_establishment

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| kind | text | no |  |  |
| branch_id | uuid | yes | FK | `branch.id` |
| state_code | bpchar | no | FK | `state.code` |
| zone | text | no |  |  |
| address | text | yes |  |  |
| se_reg_no | text | yes |  |  |
| se_valid_to | date | yes |  |  |
| osh_reg_no | text | yes |  |  |
| factory_licence | text | yes |  |  |
| factory_valid_to | date | yes |  |  |
| lin | text | yes |  |  |
| industrial | bool | no |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## lab_filing

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| key | text | no | PK |  |
| done_on | date | no |  |  |
| ref | text | yes |  |  |
| note | text | yes |  |  |

## lab_inspection

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| establishment_id | uuid | yes | FK | `lab_establishment.id` |
| kind | text | no |  |  |
| law | text | no |  |  |
| authority | text | yes |  |  |
| received_on | date | no |  |  |
| reply_due | date | yes |  |  |
| replied_on | date | yes |  |  |
| penalty | numeric | no |  |  |
| status | text | no |  |  |
| what | text | no |  |  |
| created_at | timestamptz | no |  |  |

## lab_maternity

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| kind | text | no |  |  |
| notice_on | date | yes |  |  |
| expected_on | date | yes |  |  |
| event_on | date | yes |  |  |
| from_date | date | no |  |  |
| to_date | date | no |  |  |
| days_worked | int4 | no |  |  |
| daily_wage | numeric | no |  |  |
| benefit | numeric | no |  |  |
| medical_bonus | numeric | no |  |  |
| paid_on | date | yes |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## lab_min_wage

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| state_code | bpchar | no | FK | `state.code` |
| zone | text | no |  |  |
| skill | text | no |  |  |
| from_date | date | no |  |  |
| basic | numeric | no |  |  |
| vda | numeric | no |  |  |
| source | text | yes |  |  |

## lab_profile

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| employee_id | uuid | no | PK | `employee.id` |
| company_id | uuid | no | FK | `company.id` |
| establishment_id | uuid | yes | FK | `lab_establishment.id` |
| category | text | no |  |  |
| skill | text | no |  |  |
| relative | text | yes |  |  |
| address | text | yes |  |  |
| appointment_on | date | yes |  |  |
| night_consent | bool | no |  |  |
| children | int4 | no |  |  |
| nominee | text | yes |  |  |
| updated_at | timestamptz | no |  |  |

## lab_settings

Made in `1350_labour.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| data | jsonb | no |  |  |
| updated_at | timestamptz | no |  |  |

<a id="er-treasury"></a>

# 3.1 Treasury

```mermaid
erDiagram
  borrowing {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
  }
  dp_statement {
    uuid id PK
    uuid company_id FK
    uuid borrowing_id FK
    uuid created_by FK
  }
  investment {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid close_voucher_id FK
  }
  investment_accrual {
    uuid id PK
    uuid investment_id FK
    uuid voucher_id FK
  }
  lc_bg {
    uuid id PK
    uuid company_id FK
    uuid bank_ledger_id FK
    uuid party_ledger_id FK
    uuid margin_voucher_id FK
    uuid release_voucher_id FK
  }
  dp_statement }o--|| borrowing : "borrowing_id"
  investment_accrual }o--|| investment : "investment_id"
```

Links to tables in other areas: `app_user`, `company`, `ledger`, `voucher`.

## borrowing

Made in `154_treasury.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| lender | text | no |  |  |
| account_no | text | yes |  |  |
| ledger_id | uuid | no | FK | `ledger.id` |
| sanction | numeric | no |  |  |
| sanctioned_on | date | no |  |  |
| rate | numeric | no |  |  |
| rate_type | text | no |  |  |
| start_date | date | no |  |  |
| tenure_months | int4 | yes |  |  |
| moratorium_months | int4 | no |  |  |
| repayment | text | no |  |  |
| margin_stock | numeric | no |  |  |
| margin_debtors | numeric | no |  |  |
| debtor_days | int4 | no |  |  |
| renewal_due | date | yes |  |  |
| security | text | yes |  |  |
| covenants | jsonb | no |  |  |
| interest_runs | jsonb | no |  |  |
| status | text | no |  |  |
| notes | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## dp_statement

Made in `154_treasury.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| borrowing_id | uuid | no | FK | `borrowing.id` |
| as_on | date | no |  |  |
| figures | jsonb | no |  |  |
| drawing_power | numeric | no |  |  |
| status | text | no |  |  |
| submitted_on | date | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## investment

Made in `154_treasury.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| name | text | no |  |  |
| ref_no | text | yes |  |  |
| ledger_id | uuid | no | FK | `ledger.id` |
| amount | numeric | no |  |  |
| start_date | date | no |  |  |
| maturity_date | date | yes |  |  |
| rate | numeric | yes |  |  |
| compounding | text | no |  |  |
| payout | text | no |  |  |
| units | numeric | yes |  |  |
| nav | numeric | yes |  |  |
| nav_on | date | yes |  |  |
| lien | text | yes |  |  |
| accrued_to | date | yes |  |  |
| status | text | no |  |  |
| closed_on | date | yes |  |  |
| close_voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |

## investment_accrual

Made in `154_treasury.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| investment_id | uuid | no | FK | `investment.id` |
| from_date | date | no |  |  |
| to_date | date | no |  |  |
| amount | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |

## lc_bg

Made in `154_treasury.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| bank_ledger_id | uuid | no | FK | `ledger.id` |
| number | text | no |  |  |
| party_ledger_id | uuid | yes | FK | `ledger.id` |
| beneficiary | text | no |  |  |
| purpose | text | yes |  |  |
| amount | numeric | no |  |  |
| currency | text | no |  |  |
| issued_on | date | no |  |  |
| expiry | date | no |  |  |
| claim_until | date | yes |  |  |
| margin_pct | numeric | no |  |  |
| commission | numeric | no |  |  |
| margin_voucher_id | uuid | yes | FK | `voucher.id` |
| release_voucher_id | uuid | yes | FK | `voucher.id` |
| status | text | no |  |  |
| closed_on | date | yes |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-costing-and-mis"></a>

# 3.2 Costing and MIS

```mermaid
erDiagram
  mis_pack {
    uuid id PK
    uuid company_id FK
    uuid budget_id FK
  }
  std_cost {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
  }
```

Links to tables in other areas: `budget`, `company`, `item`.

## mis_pack

Made in `157_costing.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| month | text | no |  |  |
| budget_id | uuid | yes | FK | `budget.id` |
| figures | jsonb | no |  |  |
| commentary | text | yes |  |  |
| status | text | no |  |  |
| finalised_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## std_cost

Made in `157_costing.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| item_id | uuid | no | FK | `item.id` |
| from_date | date | no |  |  |
| lines | jsonb | no |  |  |
| material | numeric | no |  |  |
| labour | numeric | no |  |  |
| overhead | numeric | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-internal-audit"></a>

# 3.3 Internal audit

```mermaid
erDiagram
  audit_query {
    uuid id PK
    uuid company_id FK
  }
  caro_item {
    uuid company_id PK
    text fy PK
    text clause PK
  }
  control_test {
    uuid id PK
    uuid company_id FK
    uuid control_id FK
  }
  risk_control {
    uuid id PK
    uuid company_id FK
  }
  control_test }o--|| risk_control : "control_id"
```

Links to tables in other areas: `company`.

## audit_query

Made in `159_internal_audit.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| raised_on | date | no |  |  |
| raised_by | text | no |  |  |
| area | text | no |  |  |
| ref | text | yes |  |  |
| query | text | no |  |  |
| priority | text | no |  |  |
| assigned_to | text | yes |  |  |
| due_on | date | yes |  |  |
| status | text | no |  |  |
| answer | text | yes |  |  |
| answered_by | text | yes |  |  |
| answered_on | date | yes |  |  |
| closed_on | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## caro_item

Made in `159_internal_audit.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| fy | text | no | PK |  |
| clause | text | no | PK |  |
| status | text | no |  |  |
| remark | text | yes |  |  |
| reviewed_by | text | yes |  |  |
| reviewed_on | date | yes |  |  |

## control_test

Made in `159_internal_audit.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| control_id | uuid | no | FK | `risk_control.id` |
| period | text | no |  |  |
| tested_on | date | no |  |  |
| tester | text | no |  |  |
| sample_size | int4 | no |  |  |
| exceptions | int4 | no |  |  |
| result | text | no |  |  |
| note | text | yes |  |  |
| action | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## risk_control

Made in `159_internal_audit.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| process | text | no |  |  |
| risk | text | no |  |  |
| control | text | no |  |  |
| control_type | text | no |  |  |
| nature | text | no |  |  |
| frequency | text | no |  |  |
| owner | text | yes |  |  |
| is_key | bool | no |  |  |
| system_check | text | yes |  |  |
| test_steps | text | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-company-secretarial"></a>

# 3.4 Company secretarial

```mermaid
erDiagram
  cs_director {
    uuid id PK
    uuid company_id FK
  }
  cs_filing {
    uuid id PK
    uuid company_id FK
  }
  cs_meeting {
    uuid id PK
    uuid company_id FK
  }
  cs_register {
    uuid id PK
    uuid company_id FK
  }
```

Links to tables in other areas: `company`.

## cs_director

Made in `163_secretarial.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| din | text | yes |  |  |
| pan | text | yes |  |  |
| role | text | no |  |  |
| email | text | yes |  |  |
| appointed_on | date | no |  |  |
| ceased_on | date | yes |  |  |
| kyc_fy | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## cs_filing

Made in `163_secretarial.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| key | text | no |  |  |
| form | text | no |  |  |
| due_on | date | yes |  |  |
| filed_on | date | no |  |  |
| srn | text | yes |  |  |
| fee | numeric | yes |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## cs_meeting

Made in `163_secretarial.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| kind | text | no |  |  |
| date | date | no |  |  |
| time | text | yes |  |  |
| venue | text | yes |  |  |
| mode | text | no |  |  |
| notice_on | date | yes |  |  |
| short_notice | bool | no |  |  |
| members_present | int4 | yes |  |  |
| agenda | jsonb | no |  |  |
| attendance | jsonb | no |  |  |
| chair | text | yes |  |  |
| minutes | text | yes |  |  |
| minutes_draft_on | date | yes |  |  |
| minutes_signed_on | date | yes |  |  |
| status | text | no |  |  |
| cancel_reason | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## cs_register

Made in `163_secretarial.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| entry_on | date | no |  |  |
| party | text | no |  |  |
| data | jsonb | no |  |  |
| ended_on | date | yes |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-documents"></a>

# 3.5 Documents

```mermaid
erDiagram
  doc_approval {
    uuid id PK
    uuid company_id FK
    uuid document_id FK
    uuid requested_by FK
  }
  doc_item {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  doc_version {
    uuid id PK
    uuid document_id FK
    uuid uploaded_by FK
  }
  doc_approval }o--|| doc_item : "document_id"
  doc_version }o--|| doc_item : "document_id"
```

Links to tables in other areas: `app_user`, `company`.

## doc_approval

Made in `164_documents.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| document_id | uuid | no | FK | `doc_item.id` |
| number | text | no |  |  |
| version | int4 | no |  |  |
| sha256 | text | no |  |  |
| purpose | text | yes |  |  |
| steps | jsonb | no |  |  |
| step | int4 | no |  |  |
| status | text | no |  |  |
| requested_by | uuid | yes | FK | `app_user.id` |
| requested_at | timestamptz | no |  |  |
| done_at | timestamptz | yes |  |  |

## doc_item

Made in `164_documents.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| title | text | no |  |  |
| category | text | no |  |  |
| party | text | yes |  |  |
| ref_no | text | yes |  |  |
| issued_on | date | yes |  |  |
| expires_on | date | yes |  |  |
| remind_days | int4 | no |  |  |
| renewal_owner | text | yes |  |  |
| confidential | bool | no |  |  |
| tags | text[] | no |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## doc_version

Made in `164_documents.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| document_id | uuid | no | FK | `doc_item.id` |
| version | int4 | no |  |  |
| file_name | text | no |  |  |
| mime | text | no |  |  |
| size | int4 | no |  |  |
| sha256 | text | no |  |  |
| data | bytea | no |  |  |
| note | text | yes |  |  |
| uploaded_by | uuid | yes | FK | `app_user.id` |
| uploaded_at | timestamptz | no |  |  |

<a id="er-capex-projects"></a>

# 3.6 Capex projects

```mermaid
erDiagram
  capex_capitalisation {
    uuid id PK
    uuid project_id FK
    uuid voucher_id FK
  }
  capex_project {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid created_by FK
  }
  capex_capitalisation }o--|| capex_project : "project_id"
```

Links to tables in other areas: `app_user`, `company`, `ledger`, `voucher`.

## capex_capitalisation

Made in `166_capex.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| project_id | uuid | no | FK | `capex_project.id` |
| date | date | no |  |  |
| voucher_id | uuid | no | FK | `voucher.id` |
| amount | numeric | no |  |  |
| assets | jsonb | no |  |  |
| created_at | timestamptz | no |  |  |

## capex_project

Made in `166_capex.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| name | text | no |  |  |
| purpose | text | yes |  |  |
| budget | numeric | no |  |  |
| heads | jsonb | no |  |  |
| tags | jsonb | no |  |  |
| ledger_id | uuid | no | FK | `ledger.id` |
| start_on | date | no |  |  |
| target_on | date | yes |  |  |
| approval_ref | text | yes |  |  |
| status | text | no |  |  |
| close_note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

<a id="er-sales-and-billing"></a>

# 4.1 Sales and billing

```mermaid
erDiagram
  beat {
    uuid id PK
    uuid company_id FK
    uuid salesman_id FK
  }
  beat_call {
    uuid id PK
    uuid company_id FK
    uuid salesman_id FK
    uuid beat_id FK
    uuid customer_id FK
    uuid created_by FK
  }
  commission_run {
    uuid id PK
    uuid company_id FK
    uuid salesman_id FK
    uuid voucher_id FK
  }
  company_dsc {
    uuid company_id PK
    uuid uploaded_by FK
  }
  mail_log {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid ledger_id FK
    uuid created_by FK
  }
  mail_setting {
    uuid company_id PK
    uuid run_as FK
    uuid updated_by FK
  }
  party_address {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    bpchar state_code FK
  }
  payment_promise {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid created_by FK
  }
  portal_notice {
    uuid id PK
    uuid company_id FK
    uuid link_id FK
    uuid ledger_id FK
    uuid voucher_id FK
    uuid checked_by FK
  }
  price_list {
    uuid id PK
    uuid company_id FK
  }
  price_list_item {
    uuid price_list_id PK
    uuid item_id PK
    text uqc PK
    numeric min_qty PK
    date valid_from PK
  }
  print_template {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  print_template_party {
    uuid ledger_id PK
    uuid template_id FK
    uuid company_id FK
  }
  recurring_invoice {
    uuid id PK
    uuid company_id FK
    uuid party_ledger_id FK
    uuid created_by FK
  }
  recurring_run {
    uuid id PK
    uuid recurring_id FK
    uuid voucher_id FK
  }
  salesman {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid user_id FK
    uuid van_godown_id FK
    uuid cash_ledger_id FK
  }
  scheme {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
    uuid item_group_id FK
    uuid price_list_id FK
  }
  signed_doc {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid signed_by FK
  }
  trade_doc_line {
    uuid doc_id PK
    int4 line_no PK
    uuid item_id FK
    uuid godown_id FK
    text uqc FK
    uuid from_doc_id FK
  }
  van_day {
    uuid id PK
    uuid company_id FK
    uuid salesman_id FK
    uuid from_godown_id FK
    uuid settle_voucher_id FK
    uuid created_by FK
  }
  beat }o--|| salesman : "salesman_id"
  beat_call }o--|| salesman : "salesman_id"
  beat_call }o--|| beat : "beat_id"
  commission_run }o--|| salesman : "salesman_id"
  price_list_item }o--|| price_list : "price_list_id"
  print_template_party }o--|| print_template : "template_id"
  recurring_run }o--|| recurring_invoice : "recurring_id"
  scheme }o--|| price_list : "price_list_id"
  van_day }o--|| salesman : "salesman_id"
```

Links to tables in other areas: `app_user`, `company`, `godown`, `item`, `item_group`, `ledger`, `portal_link`, `state`, `trade_doc`, `uqc`, `voucher`.

## beat

Made in `065_salesman.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| salesman_id | uuid | yes | FK | `salesman.id` |
| days | text[] | no |  |  |
| is_active | bool | no |  |  |

## beat_call

Made in `404_van_sales.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| salesman_id | uuid | no | FK | `salesman.id` |
| beat_id | uuid | yes | FK | `beat.id` |
| customer_id | uuid | no | FK | `ledger.id` |
| call_date | date | no |  |  |
| check_in_at | timestamptz | no |  |  |
| check_out_at | timestamptz | yes |  |  |
| lat | numeric | yes |  |  |
| lng | numeric | yes |  |  |
| outcome | text | yes |  |  |
| reason | text | yes |  |  |
| note | text | yes |  |  |
| order_ids | uuid[] | no |  |  |
| invoice_ids | uuid[] | no |  |  |
| receipt_ids | uuid[] | no |  |  |
| ordered | numeric | no |  |  |
| sold | numeric | no |  |  |
| collected | numeric | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |

## commission_run

Made in `065_salesman.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| salesman_id | uuid | no | FK | `salesman.id` |
| date_from | date | no |  |  |
| date_to | date | no |  |  |
| amount | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |

## company_dsc

Made in `085_dsc.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| subject | text | no |  |  |
| org | text | yes |  |  |
| issuer | text | no |  |  |
| serial | text | no |  |  |
| valid_from | timestamptz | no |  |  |
| valid_to | timestamptz | no |  |  |
| self_signed | bool | no |  |  |
| p12 | bytea | no |  |  |
| uploaded_by | uuid | yes | FK | `app_user.id` |
| uploaded_at | timestamptz | no |  |  |

## mail_log

Made in `300_invoice_mail.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| channel | text | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| to_addr | text | yes |  |  |
| cc | text | yes |  |  |
| subject | text | yes |  |  |
| body | text | yes |  |  |
| level | int4 | yes |  |  |
| auto | bool | no |  |  |
| status | text | no |  |  |
| error | text | yes |  |  |
| attempts | int4 | no |  |  |
| next_at | timestamptz | yes |  |  |
| message_id | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| sent_at | timestamptz | yes |  |  |

## mail_setting

Made in `300_invoice_mail.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| host | text | no |  |  |
| port | int4 | no |  |  |
| security | text | no |  |  |
| username | text | yes |  |  |
| password | bytea | yes |  |  |
| from_name | text | yes |  |  |
| from_email | text | no |  |  |
| reply_to | text | yes |  |  |
| bcc_self | bool | no |  |  |
| attach_pdf | bool | no |  |  |
| invoice_subject | text | yes |  |  |
| invoice_body | text | yes |  |  |
| auto_invoice | bool | no |  |  |
| auto_invoice_since | timestamptz | yes |  |  |
| auto_reminder | bool | no |  |  |
| reminder_every | int4 | no |  |  |
| reminder_hour | int4 | no |  |  |
| reminder_last_run | date | yes |  |  |
| run_as | uuid | yes | FK | `app_user.id` |
| updated_by | uuid | yes | FK | `app_user.id` |
| updated_at | timestamptz | no |  |  |

## party_address

Made in `1600_party_addresses.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| label | text | no |  |  |
| name | text | yes |  |  |
| gstin | text | yes |  |  |
| line1 | text | no |  |  |
| line2 | text | yes |  |  |
| city | text | no |  |  |
| pin | text | no |  |  |
| state_code | bpchar | no | FK | `state.code` |
| phone | text | yes |  |  |
| is_default | bool | no |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## payment_promise

Made in `034_promises.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| promised_on | date | no |  |  |
| pay_by | date | no |  |  |
| amount | numeric | no |  |  |
| note | text | yes |  |  |
| withdrawn | bool | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## portal_notice

Made in `084_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| link_id | uuid | yes | FK | `portal_link.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| bill_name | text | yes |  |  |
| amount | numeric | no |  |  |
| paid_on | date | no |  |  |
| mode | text | no |  |  |
| utr | text | yes |  |  |
| note | text | yes |  |  |
| status | text | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| checked_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## price_list

Made in `026_price_lists_schemes.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| side | text | no |  |  |
| is_default | bool | no |  |  |
| is_active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## price_list_item

Made in `026_price_lists_schemes.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| price_list_id | uuid | no | PK | `price_list.id` |
| item_id | uuid | no | PK | `item.id` |
| uqc | text | no | PK | `uqc.code` |
| min_qty | numeric | no | PK |  |
| valid_from | date | no | PK |  |
| rate | numeric | no |  |  |
| discount_pct | numeric | no |  |  |

## print_template

Made in `301_print_templates.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| is_default | bool | no |  |  |
| layout | jsonb | no |  |  |
| logo | bytea | yes |  |  |
| logo_type | text | yes |  |  |
| signature | bytea | yes |  |  |
| signature_type | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## print_template_party

Made in `301_print_templates.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| ledger_id | uuid | no | PK | `ledger.id` |
| template_id | uuid | no | FK | `print_template.id` |
| company_id | uuid | no | FK | `company.id` |

## recurring_invoice

Made in `032_recurring.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| party_ledger_id | uuid | no | FK | `ledger.id` |
| template | jsonb | no |  |  |
| frequency | text | no |  |  |
| day | int4 | no |  |  |
| start_date | date | no |  |  |
| end_date | date | yes |  |  |
| next_date | date | yes |  |  |
| status | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## recurring_run

Made in `032_recurring.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| recurring_id | uuid | no | FK | `recurring_invoice.id` |
| for_date | date | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| error | text | yes |  |  |
| run_at | timestamptz | no |  |  |

## salesman

Made in `065_salesman.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| phone | text | yes |  |  |
| commission_pct | numeric | no |  |  |
| basis | text | no |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| is_active | bool | no |  |  |
| created_at | timestamptz | no |  |  |
| user_id | uuid | yes | FK | `app_user.id` |
| van_godown_id | uuid | yes | FK | `godown.id` |
| cash_ledger_id | uuid | yes | FK | `ledger.id` |

## scheme

Made in `026_price_lists_schemes.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| valid_from | date | no |  |  |
| valid_to | date | no |  |  |
| item_id | uuid | yes | FK | `item.id` |
| item_group_id | uuid | yes | FK | `item_group.id` |
| min_qty | numeric | no |  |  |
| free_qty | numeric | no |  |  |
| extra_disc | numeric | no |  |  |
| price_list_id | uuid | yes | FK | `price_list.id` |
| is_active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## signed_doc

Made in `085_dsc.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| number | text | no |  |  |
| sha256 | text | no |  |  |
| signer | text | no |  |  |
| signed_at | timestamptz | no |  |  |
| signed_by | uuid | yes | FK | `app_user.id` |

## trade_doc_line

Made in `020_orders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| doc_id | uuid | no | PK | `trade_doc.id` |
| line_no | int4 | no | PK |  |
| item_id | uuid | no | FK | `item.id` |
| description | text | yes |  |  |
| godown_id | uuid | yes | FK | `godown.id` |
| qty | numeric | no |  |  |
| uqc | text | no | FK | `uqc.code` |
| factor | numeric | no |  |  |
| rate | numeric | no |  |  |
| discount_pct | numeric | no |  |  |
| taxable | numeric | no |  |  |
| gst_rate | numeric | no |  |  |
| tax | numeric | no |  |  |
| from_doc_id | uuid | yes | FK | `trade_doc.id` |
| from_line_no | int4 | yes |  |  |

## van_day

Made in `404_van_sales.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| salesman_id | uuid | no | FK | `salesman.id` |
| number | text | no |  |  |
| day | date | no |  |  |
| from_godown_id | uuid | yes | FK | `godown.id` |
| load_docs | uuid[] | no |  |  |
| unload_doc_id | uuid | yes |  |  |
| status | text | no |  |  |
| cash_expected | numeric | no |  |  |
| cash_handed | numeric | no |  |  |
| short | numeric | no |  |  |
| settle_voucher_id | uuid | yes | FK | `voucher.id` |
| note | text | yes |  |  |
| closed_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |

<a id="er-pos"></a>

# 4.2 POS

```mermaid
erDiagram
  pos_bill {
    uuid id PK
    uuid company_id FK
    uuid shift_id FK
    uuid voucher_id FK
  }
  pos_cash_move {
    uuid id PK
    uuid company_id FK
    uuid shift_id FK
    uuid voucher_id FK
  }
  pos_counter {
    uuid id PK
    uuid company_id FK
    uuid godown_id FK
    uuid cash_ledger_id FK
    uuid upi_ledger_id FK
    uuid card_ledger_id FK
    uuid walkin_ledger_id FK
  }
  pos_shift {
    uuid id PK
    uuid company_id FK
    uuid counter_id FK
    uuid opened_by FK
    uuid closed_by FK
    uuid diff_voucher_id FK
  }
  pos_bill }o--|| pos_shift : "shift_id"
  pos_cash_move }o--|| pos_shift : "shift_id"
  pos_shift }o--|| pos_counter : "counter_id"
```

Links to tables in other areas: `app_user`, `company`, `godown`, `ledger`, `voucher`.

## pos_bill

Made in `077_pos.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| shift_id | uuid | no | FK | `pos_shift.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| number | text | yes |  |  |
| at | timestamptz | no |  |  |
| total | numeric | no |  |  |
| payments | jsonb | no |  |  |
| tendered | numeric | yes |  |  |
| change_given | numeric | no |  |  |
| on_credit | numeric | no |  |  |
| offline_id | text | yes |  |  |
| made_offline_at | timestamptz | yes |  |  |

## pos_cash_move

Made in `077_pos.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| shift_id | uuid | no | FK | `pos_shift.id` |
| kind | text | no |  |  |
| amount | numeric | no |  |  |
| note | text | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| at | timestamptz | no |  |  |

## pos_counter

Made in `077_pos.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| godown_id | uuid | yes | FK | `godown.id` |
| cash_ledger_id | uuid | yes | FK | `ledger.id` |
| upi_ledger_id | uuid | yes | FK | `ledger.id` |
| card_ledger_id | uuid | yes | FK | `ledger.id` |
| walkin_ledger_id | uuid | yes | FK | `ledger.id` |
| is_active | bool | no |  |  |

## pos_shift

Made in `077_pos.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| counter_id | uuid | no | FK | `pos_counter.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| opened_at | timestamptz | no |  |  |
| opened_by | uuid | yes | FK | `app_user.id` |
| opening_cash | numeric | no |  |  |
| closed_at | timestamptz | yes |  |  |
| closed_by | uuid | yes | FK | `app_user.id` |
| denominations | jsonb | yes |  |  |
| counted_cash | numeric | yes |  |  |
| expected_cash | numeric | yes |  |  |
| difference | numeric | yes |  |  |
| diff_voucher_id | uuid | yes | FK | `voucher.id` |
| status | text | no |  |  |
| notes | text | yes |  |  |

<a id="er-crm"></a>

# 4.3 CRM

```mermaid
erDiagram
  crm_campaign {
    uuid id PK
    uuid company_id FK
  }
  crm_contact {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid lead_id FK
  }
  crm_note {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid user_id FK
  }
  crm_target {
    uuid company_id PK
    uuid salesman_id PK
    date month PK
  }
  crm_task {
    uuid id PK
    uuid company_id FK
    uuid lead_id FK
    uuid ledger_id FK
    uuid assigned_to FK
    uuid created_by FK
  }
  lead {
    uuid id PK
    uuid company_id FK
    uuid salesman_id FK
    uuid ledger_id FK
    uuid quote_id FK
    uuid created_by FK
    uuid campaign_id FK
  }
  lead_activity {
    uuid id PK
    uuid lead_id FK
    uuid user_id FK
  }
  crm_contact }o--|| lead : "lead_id"
  crm_task }o--|| lead : "lead_id"
  lead }o--|| crm_campaign : "campaign_id"
  lead_activity }o--|| lead : "lead_id"
```

Links to tables in other areas: `app_user`, `company`, `ledger`, `salesman`, `trade_doc`.

## crm_campaign

Made in `170_crm_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| channel | text | no |  |  |
| start_on | date | no |  |  |
| end_on | date | yes |  |  |
| budget | numeric | no |  |  |
| cost | numeric | no |  |  |
| token_hash | text | yes |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## crm_contact

Made in `170_crm_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| lead_id | uuid | yes | FK | `lead.id` |
| name | text | no |  |  |
| designation | text | yes |  |  |
| phone | text | yes |  |  |
| email | text | yes |  |  |
| birthday | date | yes |  |  |
| is_primary | bool | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## crm_note

Made in `170_crm_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| kind | text | no |  |  |
| text | text | no |  |  |
| user_id | uuid | yes | FK | `app_user.id` |
| at | timestamptz | no |  |  |

## crm_target

Made in `170_crm_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| salesman_id | uuid | no | PK | `salesman.id` |
| month | date | no | PK |  |
| value | numeric | no |  |  |

## crm_task

Made in `170_crm_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| title | text | no |  |  |
| kind | text | no |  |  |
| due_on | date | no |  |  |
| due_time | time | yes |  |  |
| priority | text | no |  |  |
| lead_id | uuid | yes | FK | `lead.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| assigned_to | uuid | yes | FK | `app_user.id` |
| status | text | no |  |  |
| outcome | text | yes |  |  |
| done_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## lead

Made in `070_crm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| firm | text | yes |  |  |
| phone | text | yes |  |  |
| email | text | yes |  |  |
| city | text | yes |  |  |
| source | text | yes |  |  |
| need | text | yes |  |  |
| value | numeric | yes |  |  |
| stage | text | no |  |  |
| salesman_id | uuid | yes | FK | `salesman.id` |
| next_follow_up | date | yes |  |  |
| lost_reason | text | yes |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| quote_id | uuid | yes | FK | `trade_doc.id` |
| closed_on | date | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |
| expected_close | date | yes |  |  |
| probability | int4 | yes |  |  |
| campaign_id | uuid | yes | FK | `crm_campaign.id` |

## lead_activity

Made in `070_crm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| lead_id | uuid | no | FK | `lead.id` |
| at | timestamptz | no |  |  |
| kind | text | no |  |  |
| text | text | no |  |  |
| user_id | uuid | yes | FK | `app_user.id` |

<a id="er-projects-and-services"></a>

# 4.4 Projects and services

```mermaid
erDiagram
  project {
    uuid id PK
    uuid company_id FK
    uuid customer_ledger_id FK
    uuid cost_centre_id FK
    uuid item_id FK
  }
  project_bill {
    uuid project_id PK
    text month PK
    uuid voucher_id FK
  }
  project_task {
    uuid id PK
    uuid project_id FK
    uuid owner_id FK
    uuid billed_voucher_id FK
  }
  staff_rate {
    uuid company_id PK
    uuid user_id PK
  }
  project_bill }o--|| project : "project_id"
  project_task }o--|| project : "project_id"
```

Links to tables in other areas: `app_user`, `company`, `cost_centre`, `item`, `ledger`, `voucher`.

## project

Made in `072_projects.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| customer_ledger_id | uuid | yes | FK | `ledger.id` |
| cost_centre_id | uuid | yes | FK | `cost_centre.id` |
| billing | text | no |  |  |
| item_id | uuid | yes | FK | `item.id` |
| hourly_rate | numeric | yes |  |  |
| retainer_amount | numeric | yes |  |  |
| budget_hours | numeric | yes |  |  |
| starts_on | date | yes |  |  |
| ends_on | date | yes |  |  |
| status | text | no |  |  |
| notes | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## project_bill

Made in `072_projects.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| project_id | uuid | no | PK | `project.id` |
| month | text | no | PK |  |
| voucher_id | uuid | no | FK | `voucher.id` |

## project_task

Made in `072_projects.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| project_id | uuid | no | FK | `project.id` |
| name | text | no |  |  |
| owner_id | uuid | yes | FK | `app_user.id` |
| status | text | no |  |  |
| due_on | date | yes |  |  |
| est_hours | numeric | yes |  |  |
| is_milestone | bool | no |  |  |
| milestone_amount | numeric | yes |  |  |
| billed_voucher_id | uuid | yes | FK | `voucher.id` |
| sort | int4 | no |  |  |

## staff_rate

Made in `072_projects.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| user_id | uuid | no | PK | `app_user.id` |
| cost_rate | numeric | no |  |  |

<a id="er-exports-and-imports"></a>

# 4.5 Exports and imports

```mermaid
erDiagram
  exim_licence {
    uuid id PK
    uuid company_id FK
  }
  exim_lut {
    uuid id PK
    uuid company_id FK
  }
  import_payment {
    uuid id PK
    uuid company_id FK
    uuid bill_of_entry_id FK
  }
  import_settlement {
    uuid bill_of_entry_id PK
    uuid company_id FK
    uuid licence_id FK
  }
  shipping_bill {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid incentive_voucher_id FK
    uuid licence_id FK
  }
  import_settlement }o--|| exim_licence : "licence_id"
  shipping_bill }o--|| exim_licence : "licence_id"
```

Links to tables in other areas: `bill_of_entry`, `company`, `voucher`.

## exim_licence

Made in `155_exim.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| number | text | no |  |  |
| issued_on | date | no |  |  |
| import_until | date | yes |  |  |
| obligation_until | date | no |  |  |
| duty_saved | numeric | no |  |  |
| obligation | numeric | no |  |  |
| imports | jsonb | no |  |  |
| status | text | no |  |  |
| closed_on | date | yes |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## exim_lut

Made in `155_exim.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| fy | text | no |  |  |
| arn | text | no |  |  |
| filed_on | date | no |  |  |
| valid_from | date | no |  |  |
| valid_to | date | no |  |  |
| created_at | timestamptz | no |  |  |

## import_payment

Made in `155_exim.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| bill_of_entry_id | uuid | no | FK | `bill_of_entry.id` |
| paid_on | date | no |  |  |
| currency | text | no |  |  |
| amount_fc | numeric | no |  |  |
| inr | numeric | yes |  |  |
| ref | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## import_settlement

Made in `155_exim.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| bill_of_entry_id | uuid | no | PK | `bill_of_entry.id` |
| company_id | uuid | no | FK | `company.id` |
| currency | text | no |  |  |
| invoice_fc | numeric | no |  |  |
| pay_by | date | no |  |  |
| idpms_status | text | no |  |  |
| licence_id | uuid | yes | FK | `exim_licence.id` |

## shipping_bill

Made in `155_exim.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_id | uuid | no | FK | `voucher.id` |
| sb_no | text | no |  |  |
| sb_date | date | no |  |  |
| port_code | text | no |  |  |
| leo_date | date | yes |  |  |
| currency | text | no |  |  |
| fob_fc | numeric | no |  |  |
| exch_rate | numeric | no |  |  |
| fob_inr | numeric | no |  |  |
| packages | jsonb | no |  |  |
| origin | text | yes |  |  |
| scheme | text | no |  |  |
| rodtep_pct | numeric | no |  |  |
| drawback_pct | numeric | no |  |  |
| rodtep_amount | numeric | no |  |  |
| drawback_amount | numeric | no |  |  |
| incentive_voucher_id | uuid | yes | FK | `voucher.id` |
| rodtep_received | numeric | no |  |  |
| drawback_received | numeric | no |  |  |
| licence_id | uuid | yes | FK | `exim_licence.id` |
| realise_by | date | no |  |  |
| realised | jsonb | no |  |  |
| edpms_status | text | no |  |  |
| created_at | timestamptz | no |  |  |
| incentive_receipts | jsonb | no |  |  |

<a id="er-dealer-management"></a>

# 4.6 Dealer management

```mermaid
erDiagram
  dealer {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid parent_id FK
    uuid salesman_id FK
  }
  dealer_application {
    uuid id PK
    uuid company_id FK
    uuid territory_id FK
    uuid dealer_id FK
    uuid decided_by FK
  }
  dealer_application_doc {
    uuid id PK
    uuid application_id FK
  }
  dealer_apply_link {
    uuid company_id PK
  }
  dealer_claim {
    uuid id PK
    uuid company_id FK
    uuid dealer_id FK
    uuid scheme_id FK
    uuid voucher_id FK
  }
  dealer_order {
    uuid id PK
    uuid company_id FK
    uuid dealer_id FK
    uuid sales_order_id FK
    uuid decided_by FK
  }
  dealer_payment_note {
    uuid id PK
    uuid company_id FK
    uuid dealer_id FK
    uuid voucher_id FK
    uuid decided_by FK
  }
  dealer_return {
    uuid id PK
    uuid company_id FK
    uuid dealer_id FK
    uuid decided_by FK
  }
  dealer_sale {
    uuid id PK
    uuid company_id FK
    uuid dealer_id FK
  }
  dealer_scheme {
    uuid id PK
    uuid company_id FK
  }
  dealer_stock_count {
    uuid id PK
    uuid dealer_id FK
    uuid item_id FK
  }
  dms_dealer_area {
    uuid dealer_id PK
    uuid territory_id FK
  }
  dms_target {
    uuid id PK
    uuid company_id FK
    uuid dealer_id FK
    uuid territory_id FK
  }
  dms_territory {
    uuid id PK
    uuid company_id FK
    uuid parent_id FK
    uuid manager_id FK
  }
  field_visit {
    uuid id PK
    uuid company_id FK
    uuid salesman_id FK
    uuid dealer_id FK
    uuid order_id FK
  }
  dealer }o--|| dealer : "parent_id"
  dealer_application }o--|| dms_territory : "territory_id"
  dealer_application }o--|| dealer : "dealer_id"
  dealer_application_doc }o--|| dealer_application : "application_id"
  dealer_claim }o--|| dealer : "dealer_id"
  dealer_claim }o--|| dealer_scheme : "scheme_id"
  dealer_order }o--|| dealer : "dealer_id"
  dealer_payment_note }o--|| dealer : "dealer_id"
  dealer_return }o--|| dealer : "dealer_id"
  dealer_sale }o--|| dealer : "dealer_id"
  dealer_stock_count }o--|| dealer : "dealer_id"
  dms_dealer_area }o--|| dealer : "dealer_id"
  dms_dealer_area }o--|| dms_territory : "territory_id"
  dms_target }o--|| dealer : "dealer_id"
  dms_target }o--|| dms_territory : "territory_id"
  dms_territory }o--|| dms_territory : "parent_id"
  field_visit }o--|| dealer : "dealer_id"
  field_visit }o--|| dealer_order : "order_id"
```

Links to tables in other areas: `app_user`, `company`, `item`, `ledger`, `salesman`, `trade_doc`, `voucher`.

## dealer

Made in `167_dealers.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| tier | text | no |  |  |
| parent_id | uuid | yes | FK | `dealer.id` |
| territory | text | yes |  |  |
| salesman_id | uuid | yes | FK | `salesman.id` |
| token_hash | text | yes |  |  |
| link_expires | date | yes |  |  |
| min_order | numeric | no |  |  |
| status | text | no |  |  |
| hold_reason | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## dealer_application

Made in `169_dealer_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| firm | text | no |  |  |
| person | text | yes |  |  |
| phone | text | yes |  |  |
| email | text | yes |  |  |
| gstin | text | yes |  |  |
| pan | text | yes |  |  |
| address | text | yes |  |  |
| city | text | yes |  |  |
| pin | text | yes |  |  |
| state_code | text | yes |  |  |
| tier | text | no |  |  |
| territory_id | uuid | yes | FK | `dms_territory.id` |
| bank | jsonb | yes |  |  |
| monthly | numeric | yes |  |  |
| shop | text | yes |  |  |
| status | text | no |  |  |
| reason | text | yes |  |  |
| dealer_id | uuid | yes | FK | `dealer.id` |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## dealer_application_doc

Made in `169_dealer_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| application_id | uuid | no | FK | `dealer_application.id` |
| kind | text | no |  |  |
| name | text | no |  |  |
| mime | text | no |  |  |
| bytes | bytea | no |  |  |
| created_at | timestamptz | no |  |  |

## dealer_apply_link

Made in `169_dealer_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| token_hash | text | no |  |  |
| expires | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## dealer_claim

Made in `167_dealers.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| dealer_id | uuid | no | FK | `dealer.id` |
| scheme_id | uuid | no | FK | `dealer_scheme.id` |
| achieved | numeric | no |  |  |
| earned | numeric | no |  |  |
| claimed | numeric | no |  |  |
| status | text | no |  |  |
| approved | numeric | yes |  |  |
| note | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |

## dealer_order

Made in `167_dealers.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| dealer_id | uuid | no | FK | `dealer.id` |
| date | date | no |  |  |
| source | text | no |  |  |
| lines | jsonb | no |  |  |
| total | numeric | no |  |  |
| note | text | yes |  |  |
| credit | jsonb | yes |  |  |
| status | text | no |  |  |
| reason | text | yes |  |  |
| sales_order_id | uuid | yes | FK | `trade_doc.id` |
| decided_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## dealer_payment_note

Made in `169_dealer_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| dealer_id | uuid | no | FK | `dealer.id` |
| date | date | no |  |  |
| amount | numeric | no |  |  |
| mode | text | no |  |  |
| utr | text | yes |  |  |
| note | text | yes |  |  |
| source | text | no |  |  |
| status | text | no |  |  |
| reason | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| decided_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## dealer_return

Made in `169_dealer_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| dealer_id | uuid | no | FK | `dealer.id` |
| date | date | no |  |  |
| lines | jsonb | no |  |  |
| note | text | yes |  |  |
| source | text | no |  |  |
| status | text | no |  |  |
| reason | text | yes |  |  |
| notes | jsonb | no |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## dealer_sale

Made in `167_dealers.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| dealer_id | uuid | no | FK | `dealer.id` |
| date | date | no |  |  |
| retailer | text | yes |  |  |
| lines | jsonb | no |  |  |
| value | numeric | no |  |  |
| source | text | no |  |  |
| created_at | timestamptz | no |  |  |

## dealer_scheme

Made in `167_dealers.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| valid_from | date | no |  |  |
| valid_to | date | no |  |  |
| basis | text | no |  |  |
| item_ids | uuid[] | no |  |  |
| tiers | text[] | no |  |  |
| slabs | jsonb | no |  |  |
| status | text | no |  |  |

## dealer_stock_count

Made in `167_dealers.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| dealer_id | uuid | no | FK | `dealer.id` |
| item_id | uuid | no | FK | `item.id` |
| date | date | no |  |  |
| qty | numeric | no |  |  |

## dms_dealer_area

Made in `169_dealer_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| dealer_id | uuid | no | PK | `dealer.id` |
| territory_id | uuid | no | FK | `dms_territory.id` |

## dms_target

Made in `169_dealer_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| month | date | no |  |  |
| dealer_id | uuid | yes | FK | `dealer.id` |
| territory_id | uuid | yes | FK | `dms_territory.id` |
| primary_value | numeric | no |  |  |
| secondary_value | numeric | no |  |  |

## dms_territory

Made in `169_dealer_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| level | text | no |  |  |
| parent_id | uuid | yes | FK | `dms_territory.id` |
| manager_id | uuid | yes | FK | `salesman.id` |
| created_at | timestamptz | no |  |  |

## field_visit

Made in `167_dealers.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| salesman_id | uuid | no | FK | `salesman.id` |
| dealer_id | uuid | no | FK | `dealer.id` |
| date | date | no |  |  |
| in_at | timestamp | no |  |  |
| out_at | timestamp | yes |  |  |
| lat | numeric | yes |  |  |
| lng | numeric | yes |  |  |
| outcome | text | yes |  |  |
| order_id | uuid | yes | FK | `dealer_order.id` |
| collected | numeric | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-service-and-warranty"></a>

# 4.7 Service and warranty

```mermaid
erDiagram
  complaint {
    uuid id PK
    uuid company_id FK
    uuid customer_id FK
    uuid item_id FK
    uuid ticket_id FK
  }
  service_contract {
    uuid id PK
    uuid company_id FK
    uuid customer_id FK
    uuid item_id FK
    uuid renewed_from FK
    uuid created_by FK
  }
  service_contract_bill {
    uuid contract_id PK
    date period_from PK
    uuid voucher_id FK
  }
  service_ticket {
    uuid id PK
    uuid company_id FK
    uuid customer_id FK
    uuid item_id FK
    uuid warranty_id FK
    uuid contract_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  warranty {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
    uuid customer_id FK
    uuid voucher_id FK
  }
  complaint }o--|| service_ticket : "ticket_id"
  service_contract }o--|| service_contract : "renewed_from"
  service_contract_bill }o--|| service_contract : "contract_id"
  service_ticket }o--|| warranty : "warranty_id"
  service_ticket }o--|| service_contract : "contract_id"
```

Links to tables in other areas: `app_user`, `company`, `item`, `ledger`, `voucher`.

## complaint

Made in `160_service.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| customer_id | uuid | no | FK | `ledger.id` |
| received_on | date | no |  |  |
| item_id | uuid | yes | FK | `item.id` |
| batch_or_serial | text | yes |  |  |
| ticket_id | uuid | yes | FK | `service_ticket.id` |
| category | text | no |  |  |
| severity | text | no |  |  |
| description | text | no |  |  |
| containment | text | yes |  |  |
| root_cause | text | yes |  |  |
| why | jsonb | no |  |  |
| corrective | text | yes |  |  |
| preventive | text | yes |  |  |
| owner | text | yes |  |  |
| target_on | date | yes |  |  |
| status | text | no |  |  |
| effective | bool | yes |  |  |
| closure_note | text | yes |  |  |
| closed_on | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## service_contract

Made in `160_service.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| customer_id | uuid | no | FK | `ledger.id` |
| kind | text | no |  |  |
| covers | jsonb | no |  |  |
| from_date | date | no |  |  |
| to_date | date | no |  |  |
| value | numeric | no |  |  |
| billing | text | no |  |  |
| item_id | uuid | yes | FK | `item.id` |
| visits | int4 | no |  |  |
| response_hours | int4 | yes |  |  |
| status | text | no |  |  |
| renewed_from | uuid | yes | FK | `service_contract.id` |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## service_contract_bill

Made in `160_service.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| contract_id | uuid | no | PK | `service_contract.id` |
| period_from | date | no | PK |  |
| voucher_id | uuid | yes | FK | `voucher.id` |

## service_ticket

Made in `160_service.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| customer_id | uuid | no | FK | `ledger.id` |
| contact | text | yes |  |  |
| site | text | yes |  |  |
| item_id | uuid | yes | FK | `item.id` |
| serial_no | text | yes |  |  |
| kind | text | no |  |  |
| cover | text | no |  |  |
| warranty_id | uuid | yes | FK | `warranty.id` |
| contract_id | uuid | yes | FK | `service_contract.id` |
| problem | text | no |  |  |
| priority | text | no |  |  |
| engineer | text | yes |  |  |
| opened_at | timestamp | no |  |  |
| assigned_at | timestamp | yes |  |  |
| visited_at | timestamp | yes |  |  |
| resolved_at | timestamp | yes |  |  |
| due_at | timestamp | yes |  |  |
| status | text | no |  |  |
| finding | text | yes |  |  |
| action | text | yes |  |  |
| spares | jsonb | no |  |  |
| stock_doc_ids | uuid[] | no |  |  |
| spares_cost | numeric | no |  |  |
| charge | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| signed_by | text | yes |  |  |
| rating | int4 | yes |  |  |
| feedback | text | yes |  |  |
| closed_at | timestamp | yes |  |  |
| cancel_reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## warranty

Made in `160_service.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| item_id | uuid | no | FK | `item.id` |
| serial_no | text | no |  |  |
| customer_id | uuid | yes | FK | `ledger.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| sold_on | date | no |  |  |
| months | int4 | no |  |  |
| ends_on | date | no |  |  |
| source | text | no |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-subscriptions"></a>

# 4.8 Subscriptions

```mermaid
erDiagram
  sub_bill {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid customer_id FK
  }
  sub_bill_line {
    uuid id PK
    uuid bill_id FK
    uuid subscription_id FK
    uuid sub_line_id FK
    uuid against_id FK
  }
  sub_coupon {
    uuid id PK
    uuid company_id FK
  }
  sub_event {
    uuid id PK
    uuid subscription_id FK
    uuid user_id FK
  }
  sub_line {
    uuid id PK
    uuid subscription_id FK
    uuid plan_id FK
  }
  sub_mandate {
    uuid id PK
    uuid company_id FK
    uuid customer_id FK
    uuid created_by FK
  }
  sub_plan {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
  }
  sub_reminder {
    uuid id PK
    uuid company_id FK
    uuid subscription_id FK
    uuid voucher_id FK
    uuid user_id FK
  }
  sub_request {
    uuid id PK
    uuid company_id FK
    uuid subscription_id FK
    uuid decided_by FK
  }
  sub_revrec {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid user_id FK
  }
  sub_run {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
  }
  sub_setting {
    uuid company_id PK
    uuid run_as FK
    uuid bank_ledger_id FK
    uuid deferred_ledger_id FK
  }
  sub_signup {
    uuid id PK
    uuid company_id FK
    uuid page_id FK
    uuid plan_id FK
    uuid customer_id FK
    uuid subscription_id FK
    uuid decided_by FK
  }
  sub_signup_page {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  sub_subscription {
    uuid id PK
    uuid company_id FK
    uuid customer_id FK
    uuid coupon_id FK
    uuid contract_id FK
    uuid created_by FK
    uuid renewal_quote_id FK
    uuid mandate_id FK
  }
  sub_usage {
    uuid id PK
    uuid company_id FK
    uuid subscription_id FK
    uuid plan_id FK
    uuid created_by FK
  }
  sub_bill_line }o--|| sub_bill : "bill_id"
  sub_bill_line }o--|| sub_subscription : "subscription_id"
  sub_bill_line }o--|| sub_line : "sub_line_id"
  sub_bill_line }o--|| sub_bill_line : "against_id"
  sub_event }o--|| sub_subscription : "subscription_id"
  sub_line }o--|| sub_subscription : "subscription_id"
  sub_line }o--|| sub_plan : "plan_id"
  sub_reminder }o--|| sub_subscription : "subscription_id"
  sub_request }o--|| sub_subscription : "subscription_id"
  sub_signup }o--|| sub_signup_page : "page_id"
  sub_signup }o--|| sub_plan : "plan_id"
  sub_signup }o--|| sub_subscription : "subscription_id"
  sub_subscription }o--|| sub_coupon : "coupon_id"
  sub_subscription }o--|| sub_mandate : "mandate_id"
  sub_usage }o--|| sub_subscription : "subscription_id"
  sub_usage }o--|| sub_plan : "plan_id"
```

Links to tables in other areas: `app_user`, `company`, `item`, `ledger`, `service_contract`, `trade_doc`, `voucher`.

## sub_bill

Made in `800_subscriptions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| number | text | yes |  |  |
| kind | text | no |  |  |
| date | date | no |  |  |
| customer_id | uuid | no | FK | `ledger.id` |
| amount | numeric | no |  |  |
| total | numeric | yes |  |  |
| run_id | uuid | yes |  |  |
| created_at | timestamptz | no |  |  |

## sub_bill_line

Made in `800_subscriptions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| bill_id | uuid | no | FK | `sub_bill.id` |
| subscription_id | uuid | no | FK | `sub_subscription.id` |
| sub_line_id | uuid | yes | FK | `sub_line.id` |
| against_id | uuid | yes | FK | `sub_bill_line.id` |
| line_no | int4 | no |  |  |
| what | text | no |  |  |
| period_from | date | yes |  |  |
| period_to | date | yes |  |  |
| qty | numeric | no |  |  |
| rate | numeric | no |  |  |
| amount | numeric | no |  |  |
| units | numeric | yes |  |  |

## sub_coupon

Made in `800_subscriptions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| kind | text | no |  |  |
| value | numeric | no |  |  |
| cycles | int4 | yes |  |  |
| valid_till | date | yes |  |  |
| max_uses | int4 | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## sub_event

Made in `800_subscriptions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| subscription_id | uuid | no | FK | `sub_subscription.id` |
| at | timestamptz | no |  |  |
| kind | text | no |  |  |
| detail | jsonb | no |  |  |
| user_id | uuid | yes | FK | `app_user.id` |

## sub_line

Made in `800_subscriptions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| subscription_id | uuid | no | FK | `sub_subscription.id` |
| plan_id | uuid | no | FK | `sub_plan.id` |
| qty | numeric | no |  |  |
| price | numeric | yes |  |  |
| from_date | date | no |  |  |
| to_date | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## sub_mandate

Made in `801_subscriptions_2.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| customer_id | uuid | no | FK | `ledger.id` |
| kind | text | no |  |  |
| reference | text | no |  |  |
| bank | text | yes |  |  |
| max_amount | numeric | yes |  |  |
| start_date | date | no |  |  |
| end_date | date | yes |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## sub_plan

Made in `800_subscriptions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| kind | text | no |  |  |
| item_id | uuid | no | FK | `item.id` |
| period_months | int4 | no |  |  |
| pricing | text | no |  |  |
| price | numeric | no |  |  |
| tiers | jsonb | no |  |  |
| setup_fee | numeric | no |  |  |
| trial_days | int4 | no |  |  |
| unit_name | text | yes |  |  |
| description | text | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |
| included_units | numeric | no |  |  |
| min_charge | numeric | no |  |  |
| meter | bool | no |  |  |

## sub_reminder

Made in `801_subscriptions_2.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| subscription_id | uuid | no | FK | `sub_subscription.id` |
| kind | text | no |  |  |
| step | int4 | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| channel | text | no |  |  |
| sent_to | text | yes |  |  |
| subject | text | yes |  |  |
| body | text | yes |  |  |
| error | text | yes |  |  |
| user_id | uuid | yes | FK | `app_user.id` |
| at | timestamptz | no |  |  |

## sub_request

Made in `802_subscriptions_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| subscription_id | uuid | no | FK | `sub_subscription.id` |
| kind | text | no |  |  |
| detail | jsonb | no |  |  |
| reason | text | yes |  |  |
| status | text | no |  |  |
| reply | text | yes |  |  |
| error | text | yes |  |  |
| result | jsonb | yes |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## sub_revrec

Made in `801_subscriptions_2.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| month_end | date | no |  |  |
| deferred | jsonb | no |  |  |
| total | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| at | timestamptz | no |  |  |

## sub_run

Made in `800_subscriptions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| upto | date | no |  |  |
| auto | bool | no |  |  |
| invoices | int4 | no |  |  |
| amount | numeric | no |  |  |
| errors | jsonb | no |  |  |
| user_id | uuid | yes | FK | `app_user.id` |
| at | timestamptz | no |  |  |

## sub_setting

Made in `800_subscriptions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| consolidate | bool | no |  |  |
| auto_run | bool | no |  |  |
| run_as | uuid | yes | FK | `app_user.id` |
| updated_at | timestamptz | no |  |  |
| dunning | jsonb | no |  |  |
| auto_remind | bool | no |  |  |
| renewal_days | int4[] | no |  |  |
| bank_ledger_id | uuid | yes | FK | `ledger.id` |
| revrec | bool | no |  |  |
| deferred_ledger_id | uuid | yes | FK | `ledger.id` |
| self_service | bool | no |  |  |
| self_auto | bool | no |  |  |

## sub_signup

Made in `802_subscriptions_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| page_id | uuid | no | FK | `sub_signup_page.id` |
| plan_id | uuid | no | FK | `sub_plan.id` |
| qty | numeric | no |  |  |
| name | text | no |  |  |
| contact_name | text | yes |  |  |
| gstin | text | yes |  |  |
| state_code | text | yes |  |  |
| email | text | no |  |  |
| phone | text | no |  |  |
| address | text | yes |  |  |
| pin | text | yes |  |  |
| status | text | no |  |  |
| customer_id | uuid | yes | FK | `ledger.id` |
| subscription_id | uuid | yes | FK | `sub_subscription.id` |
| error | text | yes |  |  |
| reply | text | yes |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## sub_signup_page

Made in `802_subscriptions_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| key | text | no |  |  |
| title | text | no |  |  |
| intro | text | yes |  |  |
| terms | text | yes |  |  |
| plan_ids | uuid[] | no |  |  |
| is_on | bool | no |  |  |
| auto_create | bool | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## sub_subscription

Made in `800_subscriptions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| customer_id | uuid | no | FK | `ledger.id` |
| status | text | no |  |  |
| start_date | date | no |  |  |
| trial_end | date | yes |  |  |
| anchor_date | date | no |  |  |
| period_months | int4 | no |  |  |
| align | text | no |  |  |
| bill_timing | text | no |  |  |
| term_months | int4 | yes |  |  |
| term_end | date | yes |  |  |
| auto_renew | bool | no |  |  |
| notice_days | int4 | no |  |  |
| escalation_pct | numeric | no |  |  |
| billed_until | date | no |  |  |
| setup_billed | bool | no |  |  |
| coupon_id | uuid | yes | FK | `sub_coupon.id` |
| coupon_left | int4 | yes |  |  |
| pause_from | date | yes |  |  |
| cancel_at | date | yes |  |  |
| cancel_reason | text | yes |  |  |
| contract_id | uuid | yes | FK | `service_contract.id` |
| ref_no | text | yes |  |  |
| note | text | yes |  |  |
| source | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| renewal_quote_id | uuid | yes | FK | `trade_doc.id` |
| renewal_note | text | yes |  |  |
| mandate_id | uuid | yes | FK | `sub_mandate.id` |

## sub_usage

Made in `801_subscriptions_2.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| subscription_id | uuid | no | FK | `sub_subscription.id` |
| plan_id | uuid | no | FK | `sub_plan.id` |
| on_date | date | no |  |  |
| qty | numeric | no |  |  |
| reading | numeric | yes |  |  |
| source | text | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

<a id="er-customer-portal"></a>

# 4.9 Customer portal

```mermaid
erDiagram
  cp_confirm {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid login_id FK
    uuid sent_by FK
  }
  cp_dispute {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid login_id FK
    uuid voucher_id FK
    uuid credit_id FK
  }
  cp_doc {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid login_id FK
    uuid user_id FK
  }
  cp_event {
    int8 id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid login_id FK
  }
  cp_login {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid created_by FK
  }
  cp_payment {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid login_id FK
    uuid voucher_id FK
  }
  cp_quote_reply {
    uuid doc_id PK
    uuid company_id FK
    uuid login_id FK
    uuid order_id FK
    uuid seen_by FK
  }
  cp_reorder {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid login_id FK
    uuid from_doc_id FK
    uuid quote_id FK
  }
  cp_session {
    text token_hash PK
    uuid login_id FK
    uuid link_id FK
  }
  cp_setting {
    uuid company_id PK
    uuid clearing_ledger FK
    uuid fee_ledger FK
  }
  cp_tds {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid login_id FK
    uuid voucher_id FK
    uuid checked_by FK
  }
  cp_webhook {
    int8 id PK
    uuid company_id FK
  }
  cp_confirm }o--|| cp_login : "login_id"
  cp_dispute }o--|| cp_login : "login_id"
  cp_doc }o--|| cp_login : "login_id"
  cp_event }o--|| cp_login : "login_id"
  cp_payment }o--|| cp_login : "login_id"
  cp_quote_reply }o--|| cp_login : "login_id"
  cp_reorder }o--|| cp_login : "login_id"
  cp_session }o--|| cp_login : "login_id"
  cp_tds }o--|| cp_login : "login_id"
```

Links to tables in other areas: `app_user`, `company`, `ledger`, `portal_link`, `trade_doc`, `voucher`.

## cp_confirm

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| as_on | date | no |  |  |
| our_balance | numeric | no |  |  |
| status | text | no |  |  |
| their_balance | numeric | yes |  |  |
| note | text | yes |  |  |
| login_id | uuid | yes | FK | `cp_login.id` |
| sent_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| answered_at | timestamptz | yes |  |  |

## cp_dispute

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| login_id | uuid | yes | FK | `cp_login.id` |
| number | text | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| bill_name | text | no |  |  |
| reason | text | no |  |  |
| amount | numeric | no |  |  |
| status | text | no |  |  |
| outcome | text | yes |  |  |
| credit_id | uuid | yes | FK | `voucher.id` |
| messages | jsonb | no |  |  |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |
| closed_at | timestamptz | yes |  |  |

## cp_doc

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| direction | text | no |  |  |
| title | text | no |  |  |
| kind | text | no |  |  |
| file_name | text | no |  |  |
| file_mime | text | no |  |  |
| file | bytea | no |  |  |
| login_id | uuid | yes | FK | `cp_login.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| seen | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## cp_event

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int8 | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| login_id | uuid | yes | FK | `cp_login.id` |
| what | text | no |  |  |
| ref | text | yes |  |  |
| at | timestamptz | no |  |  |

## cp_login

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| email | text | no |  |  |
| name | text | no |  |  |
| phone | text | yes |  |  |
| is_admin | bool | no |  |  |
| password_hash | text | yes |  |  |
| invite_hash | text | yes |  |  |
| invite_expires | timestamptz | yes |  |  |
| status | text | no |  |  |
| failed | int4 | no |  |  |
| locked_until | timestamptz | yes |  |  |
| last_login_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## cp_payment

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| login_id | uuid | yes | FK | `cp_login.id` |
| number | text | no |  |  |
| gateway | text | no |  |  |
| order_id | text | no |  |  |
| payment_id | text | yes |  |  |
| amount | numeric | no |  |  |
| fee | numeric | no |  |  |
| bills | jsonb | no |  |  |
| status | text | no |  |  |
| method | text | yes |  |  |
| error | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |
| paid_at | timestamptz | yes |  |  |

## cp_quote_reply

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| doc_id | uuid | no | PK | `trade_doc.id` |
| company_id | uuid | no | FK | `company.id` |
| status | text | no |  |  |
| signed_name | text | yes |  |  |
| po_number | text | yes |  |  |
| note | text | yes |  |  |
| login_id | uuid | yes | FK | `cp_login.id` |
| at | timestamptz | no |  |  |
| order_id | uuid | yes | FK | `trade_doc.id` |
| seen_by | uuid | yes | FK | `app_user.id` |
| seen_at | timestamptz | yes |  |  |

## cp_reorder

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| login_id | uuid | yes | FK | `cp_login.id` |
| number | text | no |  |  |
| from_doc_id | uuid | yes | FK | `trade_doc.id` |
| lines | jsonb | no |  |  |
| note | text | yes |  |  |
| status | text | no |  |  |
| quote_id | uuid | yes | FK | `trade_doc.id` |
| reply | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## cp_session

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| token_hash | text | no | PK |  |
| login_id | uuid | no | FK | `cp_login.id` |
| link_id | uuid | yes | FK | `portal_link.id` |
| expires_at | timestamptz | no |  |  |
| last_seen_at | timestamptz | no |  |  |
| revoked_at | timestamptz | yes |  |  |

## cp_setting

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| portal_on | bool | no |  |  |
| show_quotes | bool | no |  |  |
| show_orders | bool | no |  |  |
| allow_disputes | bool | no |  |  |
| allow_tds | bool | no |  |  |
| pay_on | bool | no |  |  |
| gateway | text | no |  |  |
| key_id | text | yes |  |  |
| key_secret | bytea | yes |  |  |
| webhook_secret | bytea | yes |  |  |
| hook_key | text | yes |  |  |
| clearing_ledger | uuid | yes | FK | `ledger.id` |
| fee_ledger | uuid | yes | FK | `ledger.id` |
| fee_pct | numeric | no |  |  |
| min_pay | numeric | no |  |  |
| welcome | text | yes |  |  |
| updated_at | timestamptz | no |  |  |

## cp_tds

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| login_id | uuid | yes | FK | `cp_login.id` |
| number | text | no |  |  |
| fy | text | no |  |  |
| quarter | text | no |  |  |
| cert_no | text | no |  |  |
| tan | text | yes |  |  |
| section | text | yes |  |  |
| amount_paid | numeric | no |  |  |
| tds | numeric | no |  |  |
| bills | jsonb | no |  |  |
| file_name | text | yes |  |  |
| file_mime | text | yes |  |  |
| file | bytea | yes |  |  |
| status | text | no |  |  |
| reason | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| checked_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## cp_webhook

Made in `1150_customer_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int8 | no | PK |  |
| company_id | uuid | yes | FK | `company.id` |
| event_id | text | yes |  |  |
| ok | bool | no |  |  |
| note | text | yes |  |  |
| at | timestamptz | no |  |  |

<a id="er-appointments"></a>

# 4.10 Appointments

```mermaid
erDiagram
  apt_block {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid resource_id FK
    uuid created_by FK
  }
  apt_booking {
    uuid id PK
    uuid company_id FK
    uuid type_id FK
    uuid employee_id FK
    uuid resource_id FK
    uuid ledger_id FK
    uuid receipt_id FK
    uuid invoice_id FK
    uuid created_by FK
  }
  apt_hours {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
  }
  apt_notice {
    uuid id PK
    uuid company_id FK
    uuid booking_id FK
  }
  apt_resource {
    uuid id PK
    uuid company_id FK
  }
  apt_setting {
    uuid company_id PK
  }
  apt_type {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
  }
  apt_type_resource {
    uuid type_id PK
    uuid resource_id PK
  }
  apt_type_staff {
    uuid type_id PK
    uuid employee_id PK
  }
  apt_webhook {
    uuid company_id PK
    text event_id PK
  }
  apt_block }o--|| apt_resource : "resource_id"
  apt_booking }o--|| apt_type : "type_id"
  apt_booking }o--|| apt_resource : "resource_id"
  apt_notice }o--|| apt_booking : "booking_id"
  apt_type_resource }o--|| apt_type : "type_id"
  apt_type_resource }o--|| apt_resource : "resource_id"
  apt_type_staff }o--|| apt_type : "type_id"
```

Links to tables in other areas: `app_user`, `company`, `employee`, `item`, `ledger`, `voucher`.

## apt_block

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | yes | FK | `employee.id` |
| resource_id | uuid | yes | FK | `apt_resource.id` |
| starts | timestamptz | no |  |  |
| ends | timestamptz | no |  |  |
| reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |

## apt_booking

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| type_id | uuid | no | FK | `apt_type.id` |
| employee_id | uuid | yes | FK | `employee.id` |
| resource_id | uuid | yes | FK | `apt_resource.id` |
| starts | timestamptz | no |  |  |
| ends | timestamptz | no |  |  |
| seats | int4 | no |  |  |
| status | text | no |  |  |
| name | text | no |  |  |
| phone | text | yes |  |  |
| email | text | yes |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| answers | jsonb | no |  |  |
| notes | text | yes |  |  |
| source | text | no |  |  |
| price | numeric | no |  |  |
| pay_status | text | no |  |  |
| pay_gateway | text | yes |  |  |
| pay_order_id | text | yes |  |  |
| payment_id | text | yes |  |  |
| pay_fee | numeric | no |  |  |
| paid_at | timestamptz | yes |  |  |
| receipt_id | uuid | yes | FK | `voucher.id` |
| invoice_id | uuid | yes | FK | `voucher.id` |
| pay_error | text | yes |  |  |
| cancel_reason | text | yes |  |  |
| moved_count | int4 | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## apt_hours

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| dow | int4 | no |  |  |
| starts | time | no |  |  |
| ends | time | no |  |  |

## apt_notice

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| booking_id | uuid | no | FK | `apt_booking.id` |
| kind | text | no |  |  |
| hours | int4 | no |  |  |
| channel | text | no |  |  |
| status | text | no |  |  |
| error | text | yes |  |  |
| at | timestamptz | no |  |  |

## apt_resource

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| kind | text | no |  |  |
| capacity | int4 | no |  |  |
| active | bool | no |  |  |

## apt_setting

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| page_key | text | no |  |  |
| page_on | bool | no |  |  |
| title | text | yes |  |  |
| intro | text | yes |  |  |
| slot_step | int4 | no |  |  |
| day_from | time | no |  |  |
| day_to | time | no |  |  |
| remind_hours | int4[] | no |  |  |
| cancel_hours | int4 | no |  |  |
| wa_on | bool | no |  |  |
| mail_on | bool | no |  |  |
| site_url | text | yes |  |  |
| tell_staff | bool | no |  |  |
| updated_at | timestamptz | no |  |  |

## apt_type

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| description | text | yes |  |  |
| duration_min | int4 | no |  |  |
| buffer_before | int4 | no |  |  |
| buffer_after | int4 | no |  |  |
| price | numeric | no |  |  |
| gst_rate | numeric | no |  |  |
| sac | text | no |  |  |
| item_id | uuid | yes | FK | `item.id` |
| pay_mode | text | no |  |  |
| location | text | no |  |  |
| location_note | text | yes |  |  |
| seats | int4 | no |  |  |
| assign | text | no |  |  |
| notice_hours | int4 | no |  |  |
| ahead_days | int4 | no |  |  |
| questions | jsonb | no |  |  |
| color | text | no |  |  |
| on_page | bool | no |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## apt_type_resource

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| type_id | uuid | no | PK | `apt_type.id` |
| resource_id | uuid | no | PK | `apt_resource.id` |

## apt_type_staff

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| type_id | uuid | no | PK | `apt_type.id` |
| employee_id | uuid | no | PK | `employee.id` |

## apt_webhook

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| event_id | text | no | PK |  |
| at | timestamptz | no |  |  |

<a id="er-government-tenders"></a>

# 5.1 Government tenders

```mermaid
erDiagram
  gt_bidder {
    uuid id PK
    uuid tender_id FK
    uuid competitor_id FK
  }
  gt_check {
    uuid tender_id PK
    int4 line_no PK
    uuid doc_id FK
  }
  gt_competitor {
    uuid id PK
    uuid company_id FK
  }
  gt_consignee {
    uuid id PK
    uuid order_id FK
  }
  gt_corrigendum {
    uuid id PK
    uuid tender_id FK
    uuid by_user FK
  }
  gt_delivery {
    uuid id PK
    uuid company_id FK
    uuid order_id FK
    uuid consignee_id FK
    uuid voucher_id FK
    uuid receipt_voucher_id FK
  }
  gt_doc {
    uuid id PK
    uuid company_id FK
  }
  gt_order {
    uuid id PK
    uuid company_id FK
    uuid tender_id FK
    uuid buyer_ledger_id FK
    uuid sales_order_id FK
    uuid created_by FK
  }
  gt_order_line {
    uuid order_id PK
    int4 line_no PK
    uuid item_id FK
  }
  gt_ra_round {
    uuid tender_id PK
    int4 round PK
  }
  gt_security {
    uuid id PK
    uuid company_id FK
    uuid tender_id FK
    uuid order_id FK
    uuid bank_ledger_id FK
    uuid voucher_id FK
    uuid close_voucher_id FK
    uuid lc_bg_id FK
    uuid created_by FK
  }
  gt_settings {
    uuid company_id PK
  }
  gt_task {
    uuid id PK
    uuid tender_id FK
    uuid assignee_id FK
  }
  gt_tender {
    uuid id PK
    uuid company_id FK
    uuid owner_id FK
    uuid created_by FK
  }
  gt_watch {
    uuid id PK
    uuid company_id FK
  }
  gt_bidder }o--|| gt_tender : "tender_id"
  gt_bidder }o--|| gt_competitor : "competitor_id"
  gt_check }o--|| gt_tender : "tender_id"
  gt_check }o--|| gt_doc : "doc_id"
  gt_consignee }o--|| gt_order : "order_id"
  gt_corrigendum }o--|| gt_tender : "tender_id"
  gt_delivery }o--|| gt_order : "order_id"
  gt_delivery }o--|| gt_consignee : "consignee_id"
  gt_order }o--|| gt_tender : "tender_id"
  gt_order_line }o--|| gt_order : "order_id"
  gt_ra_round }o--|| gt_tender : "tender_id"
  gt_security }o--|| gt_tender : "tender_id"
  gt_security }o--|| gt_order : "order_id"
  gt_task }o--|| gt_tender : "tender_id"
```

Links to tables in other areas: `app_user`, `company`, `item`, `lc_bg`, `ledger`, `trade_doc`, `voucher`.

## gt_bidder

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| tender_id | uuid | no | FK | `gt_tender.id` |
| competitor_id | uuid | yes | FK | `gt_competitor.id` |
| is_us | bool | no |  |  |
| name | text | no |  |  |
| quoted | numeric | yes |  |  |
| tech_ok | bool | no |  |  |
| mse | bool | no |  |  |
| rank | int4 | yes |  |  |

## gt_check

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| tender_id | uuid | no | PK | `gt_tender.id` |
| line_no | int4 | no | PK |  |
| title | text | no |  |  |
| doc_id | uuid | yes | FK | `gt_doc.id` |
| required | bool | no |  |  |
| done | bool | no |  |  |

## gt_competitor

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| gstin | text | yes |  |  |
| mse | bool | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## gt_consignee

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| order_id | uuid | no | FK | `gt_order.id` |
| name | text | no |  |  |
| address | text | yes |  |  |
| state | text | yes |  |  |
| deliver_by | date | yes |  |  |
| value | numeric | no |  |  |

## gt_corrigendum

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| tender_id | uuid | no | FK | `gt_tender.id` |
| on_date | date | no |  |  |
| what | text | no |  |  |
| old_due | timestamptz | yes |  |  |
| new_due | timestamptz | yes |  |  |
| by_user | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## gt_delivery

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| order_id | uuid | no | FK | `gt_order.id` |
| consignee_id | uuid | yes | FK | `gt_consignee.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| invoice_no | text | no |  |  |
| invoice_date | date | no |  |  |
| amount | numeric | no |  |  |
| taxable | numeric | yes |  |  |
| delivered_on | date | yes |  |  |
| crac_on | date | yes |  |  |
| crac_no | text | yes |  |  |
| auto_crac | bool | no |  |  |
| paid_on | date | yes |  |  |
| paid_amount | numeric | yes |  |  |
| gst_tds | numeric | no |  |  |
| it_tds | numeric | no |  |  |
| ld | numeric | no |  |  |
| other_ded | numeric | no |  |  |
| receipt_voucher_id | uuid | yes | FK | `voucher.id` |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## gt_doc

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| title | text | no |  |  |
| number | text | yes |  |  |
| issued_on | date | yes |  |  |
| valid_to | date | yes |  |  |
| file | bytea | yes |  |  |
| file_name | text | yes |  |  |
| mime | text | yes |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## gt_order

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| tender_id | uuid | yes | FK | `gt_tender.id` |
| kind | text | no |  |  |
| order_no | text | no |  |  |
| order_date | date | no |  |  |
| buyer_org | text | no |  |  |
| buyer_ledger_id | uuid | yes | FK | `ledger.id` |
| value | numeric | no |  |  |
| deliver_by | date | yes |  |  |
| pbg_pct | numeric | no |  |  |
| ld_pct_week | numeric | yes |  |  |
| ld_cap_pct | numeric | yes |  |  |
| status | text | no |  |  |
| sales_order_id | uuid | yes | FK | `trade_doc.id` |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## gt_order_line

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| order_id | uuid | no | PK | `gt_order.id` |
| line_no | int4 | no | PK |  |
| item_id | uuid | yes | FK | `item.id` |
| description | text | no |  |  |
| qty | numeric | no |  |  |
| rate | numeric | no |  |  |
| gst_rate | numeric | no |  |  |

## gt_ra_round

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| tender_id | uuid | no | PK | `gt_tender.id` |
| round | int4 | no | PK |  |
| our_price | numeric | no |  |  |
| l1_price | numeric | yes |  |  |
| our_rank | int4 | yes |  |  |
| at | timestamptz | no |  |  |

## gt_security

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| tender_id | uuid | yes | FK | `gt_tender.id` |
| order_id | uuid | yes | FK | `gt_order.id` |
| mode | text | no |  |  |
| amount | numeric | no |  |  |
| ref_no | text | yes |  |  |
| bank_ledger_id | uuid | yes | FK | `ledger.id` |
| paid_on | date | no |  |  |
| valid_to | date | yes |  |  |
| claim_until | date | yes |  |  |
| status | text | no |  |  |
| exempt_reason | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| close_voucher_id | uuid | yes | FK | `voucher.id` |
| lc_bg_id | uuid | yes | FK | `lc_bg.id` |
| closed_on | date | yes |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## gt_settings

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| profile | jsonb | no |  |  |
| crac_days | int4 | no |  |  |
| pay_days | int4 | no |  |  |
| ld_pct_week | numeric | no |  |  |
| ld_cap_pct | numeric | no |  |  |
| bank_rate | numeric | no |  |  |
| margin_pct | numeric | no |  |  |
| updated_at | timestamptz | no |  |  |

## gt_task

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| tender_id | uuid | no | FK | `gt_tender.id` |
| title | text | no |  |  |
| assignee_id | uuid | yes | FK | `app_user.id` |
| due_on | date | yes |  |  |
| done | bool | no |  |  |
| done_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## gt_tender

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| source | text | no |  |  |
| portal | text | yes |  |  |
| ref_no | text | yes |  |  |
| title | text | no |  |  |
| buyer_org | text | yes |  |  |
| buyer_office | text | yes |  |  |
| state | text | yes |  |  |
| category | text | yes |  |  |
| value_est | numeric | yes |  |  |
| qty_note | text | yes |  |  |
| emd_amount | numeric | no |  |  |
| emd_exempt_ok | bool | no |  |  |
| pbg_pct | numeric | no |  |  |
| tender_fee | numeric | no |  |  |
| bid_type | text | no |  |  |
| mse_pref | bool | no |  |  |
| mii_applies | bool | no |  |  |
| startup_relax | bool | no |  |  |
| min_turnover | numeric | yes |  |  |
| min_experience | int4 | yes |  |  |
| published_on | date | yes |  |  |
| prebid_at | timestamptz | yes |  |  |
| query_by | date | yes |  |  |
| due_at | timestamptz | yes |  |  |
| opening_at | timestamptz | yes |  |  |
| url | text | yes |  |  |
| description | text | yes |  |  |
| status | text | no |  |  |
| owner_id | uuid | yes | FK | `app_user.id` |
| watch_score | int4 | no |  |  |
| watch_hits | text[] | no |  |  |
| go_marks | jsonb | no |  |  |
| go_note | text | yes |  |  |
| price | jsonb | no |  |  |
| quoted | numeric | yes |  |  |
| submitted_at | timestamptz | yes |  |  |
| tech_result | text | yes |  |  |
| our_rank | int4 | yes |  |  |
| l1_value | numeric | yes |  |  |
| result_on | date | yes |  |  |
| loss_reason | text | yes |  |  |
| result_note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## gt_watch

Made in `1250_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| keywords | text[] | no |  |  |
| states | text[] | no |  |  |
| sources | text[] | no |  |  |
| min_value | numeric | yes |  |  |
| max_value | numeric | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-purchase"></a>

# 6.1 Purchase

```mermaid
erDiagram
  bill_of_entry {
    uuid id PK
    uuid company_id FK
    uuid supplier_id FK
    uuid purchase_id FK
    uuid voucher_id FK
    uuid landed_id FK
  }
  landed_cost {
    uuid id PK
    uuid company_id FK
    uuid source_voucher_id FK
    uuid created_by FK
  }
  landed_cost_line {
    uuid landed_cost_id PK
    uuid voucher_id PK
    int4 line_no PK
  }
  msme_form1_reason {
    uuid company_id PK
    text period PK
    uuid ledger_id PK
  }
  msme_reminder {
    uuid company_id PK
    uuid ledger_id PK
    text bill PK
    text stage PK
  }
  vendor_doc {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid uploaded_by FK
  }
  vendor_profile {
    uuid company_id PK
    uuid ledger_id PK
    uuid approved_by FK
  }
  vendor_upload {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid link_id FK
    uuid po_id FK
    uuid voucher_id FK
    uuid checked_by FK
  }
  bill_of_entry }o--|| landed_cost : "landed_id"
  landed_cost_line }o--|| landed_cost : "landed_cost_id"
```

Links to tables in other areas: `app_user`, `company`, `ledger`, `portal_link`, `trade_doc`, `voucher`.

## bill_of_entry

Made in `067_bill_of_entry.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| be_no | text | no |  |  |
| be_date | date | no |  |  |
| port_code | text | no |  |  |
| supplier_id | uuid | yes | FK | `ledger.id` |
| purchase_id | uuid | yes | FK | `voucher.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| landed_id | uuid | yes | FK | `landed_cost.id` |
| lines | jsonb | no |  |  |
| assessable | numeric | no |  |  |
| bcd | numeric | no |  |  |
| sws | numeric | no |  |  |
| igst | numeric | no |  |  |
| cess | numeric | no |  |  |
| status | text | no |  |  |
| created_at | timestamptz | no |  |  |

## landed_cost

Made in `030_landed_cost.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| source_voucher_id | uuid | yes | FK | `voucher.id` |
| description | text | no |  |  |
| amount | numeric | no |  |  |
| basis | text | no |  |  |
| status | text | no |  |  |
| cancel_reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## landed_cost_line

Made in `030_landed_cost.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| landed_cost_id | uuid | no | PK | `landed_cost.id` |
| voucher_id | uuid | no | PK | `voucher.id` |
| line_no | int4 | no | PK |  |
| amount | numeric | no |  |  |

## msme_form1_reason

Made in `402_msme_tracker.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| period | text | no | PK |  |
| ledger_id | uuid | no | PK | `ledger.id` |
| reason | text | no |  |  |
| updated_at | timestamptz | no |  |  |

## msme_reminder

Made in `402_msme_tracker.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| ledger_id | uuid | no | PK | `ledger.id` |
| bill | text | no | PK |  |
| stage | text | no | PK |  |
| sent_at | timestamptz | no |  |  |

## vendor_doc

Made in `098_vendor_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| kind | text | no |  |  |
| file_name | text | no |  |  |
| mime | text | no |  |  |
| size | int4 | no |  |  |
| data | bytea | no |  |  |
| expires_on | date | yes |  |  |
| source | text | no |  |  |
| verified | bool | no |  |  |
| uploaded_by | uuid | yes | FK | `app_user.id` |
| uploaded_at | timestamptz | no |  |  |

## vendor_profile

Made in `098_vendor_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| ledger_id | uuid | no | PK | `ledger.id` |
| status | text | no |  |  |
| category | text | yes |  |  |
| contact_name | text | yes |  |  |
| notes | text | yes |  |  |
| blocked_reason | text | yes |  |  |
| approved_by | uuid | yes | FK | `app_user.id` |
| approved_at | timestamptz | yes |  |  |
| updated_at | timestamptz | no |  |  |

## vendor_upload

Made in `098_vendor_portal.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| link_id | uuid | yes | FK | `portal_link.id` |
| po_id | uuid | yes | FK | `trade_doc.id` |
| bill_no | text | no |  |  |
| bill_date | date | no |  |  |
| amount | numeric | no |  |  |
| file_name | text | no |  |  |
| mime | text | no |  |  |
| size | int4 | no |  |  |
| data | bytea | no |  |  |
| note | text | yes |  |  |
| status | text | no |  |  |
| reason | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| draft_id | uuid | yes |  |  |
| checked_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

<a id="er-sourcing"></a>

# 6.2 Sourcing

```mermaid
erDiagram
  rate_contract {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid rfq_id FK
  }
  rfq {
    uuid id PK
    uuid company_id FK
    uuid awarded_to FK
    uuid order_id FK
  }
  rfq_vendor {
    uuid id PK
    uuid company_id FK
    uuid rfq_id FK
    uuid ledger_id FK
  }
  vendor_contract {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid renewed_to FK
  }
  rate_contract }o--|| rfq : "rfq_id"
  rfq_vendor }o--|| rfq : "rfq_id"
  vendor_contract }o--|| vendor_contract : "renewed_to"
```

Links to tables in other areas: `company`, `ledger`, `trade_doc`.

## rate_contract

Made in `158_sourcing.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| number | text | no |  |  |
| from_date | date | no |  |  |
| to_date | date | no |  |  |
| lines | jsonb | no |  |  |
| rfq_id | uuid | yes | FK | `rfq.id` |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## rfq

Made in `158_sourcing.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| due_on | date | no |  |  |
| title | text | no |  |  |
| lines | jsonb | no |  |  |
| terms | text | yes |  |  |
| status | text | no |  |  |
| awarded_to | uuid | yes | FK | `ledger.id` |
| order_id | uuid | yes | FK | `trade_doc.id` |
| award_note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## rfq_vendor

Made in `158_sourcing.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| rfq_id | uuid | no | FK | `rfq.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| token_hash | text | no |  |  |
| status | text | no |  |  |
| quote | jsonb | yes |  |  |
| quoted_at | timestamptz | yes |  |  |
| quoted_by | text | no |  |  |
| views | int4 | no |  |  |

## vendor_contract

Made in `158_sourcing.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| title | text | no |  |  |
| kind | text | no |  |  |
| from_date | date | no |  |  |
| to_date | date | no |  |  |
| value | numeric | yes |  |  |
| notice_days | int4 | no |  |  |
| auto_renew | bool | no |  |  |
| status | text | no |  |  |
| renewed_to | uuid | yes | FK | `vendor_contract.id` |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-vendor-portal"></a>

# 7.1 Vendor portal

```mermaid
erDiagram
  po_ack {
    uuid po_id PK
    uuid company_id FK
    uuid login_id FK
  }
  vendor_asn {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid po_id FK
    uuid grn_id FK
    uuid login_id FK
  }
  vendor_balance_conf {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid login_id FK
    uuid created_by FK
  }
  vendor_change {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid doc_id FK
    uuid login_id FK
    uuid decided_by FK
  }
  vendor_login {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid created_by FK
  }
  vendor_query {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
  }
  vendor_session {
    text token_hash PK
    uuid login_id FK
  }
  po_ack }o--|| vendor_login : "login_id"
  vendor_asn }o--|| vendor_login : "login_id"
  vendor_balance_conf }o--|| vendor_login : "login_id"
  vendor_change }o--|| vendor_login : "login_id"
  vendor_session }o--|| vendor_login : "login_id"
```

Links to tables in other areas: `app_user`, `company`, `ledger`, `trade_doc`, `vendor_doc`.

## po_ack

Made in `168_vendor_logins.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| po_id | uuid | no | PK | `trade_doc.id` |
| company_id | uuid | no | FK | `company.id` |
| status | text | no |  |  |
| promised_on | date | yes |  |  |
| note | text | yes |  |  |
| login_id | uuid | yes | FK | `vendor_login.id` |
| at | timestamptz | no |  |  |

## vendor_asn

Made in `168_vendor_logins.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| number | text | no |  |  |
| po_id | uuid | no | FK | `trade_doc.id` |
| ship_date | date | no |  |  |
| expected_on | date | yes |  |  |
| invoice_no | text | yes |  |  |
| vehicle_no | text | yes |  |  |
| transporter | text | yes |  |  |
| lr_no | text | yes |  |  |
| eway_bill | text | yes |  |  |
| lines | jsonb | no |  |  |
| status | text | no |  |  |
| grn_id | uuid | yes | FK | `trade_doc.id` |
| login_id | uuid | yes | FK | `vendor_login.id` |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## vendor_balance_conf

Made in `168_vendor_logins.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| as_on | date | no |  |  |
| our_balance | numeric | no |  |  |
| status | text | no |  |  |
| their_balance | numeric | yes |  |  |
| note | text | yes |  |  |
| login_id | uuid | yes | FK | `vendor_login.id` |
| responded_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## vendor_change

Made in `168_vendor_logins.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| kind | text | no |  |  |
| data | jsonb | no |  |  |
| before | jsonb | yes |  |  |
| doc_id | uuid | yes | FK | `vendor_doc.id` |
| status | text | no |  |  |
| reason | text | yes |  |  |
| login_id | uuid | yes | FK | `vendor_login.id` |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## vendor_login

Made in `168_vendor_logins.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| email | text | no |  |  |
| name | text | no |  |  |
| is_admin | bool | no |  |  |
| password_hash | text | yes |  |  |
| invite_hash | text | yes |  |  |
| invite_expires | timestamptz | yes |  |  |
| status | text | no |  |  |
| failed | int4 | no |  |  |
| locked_until | timestamptz | yes |  |  |
| last_login_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## vendor_query

Made in `168_vendor_logins.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| number | text | no |  |  |
| about | text | no |  |  |
| ref | text | yes |  |  |
| subject | text | no |  |  |
| status | text | no |  |  |
| messages | jsonb | no |  |  |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## vendor_session

Made in `168_vendor_logins.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| token_hash | text | no | PK |  |
| login_id | uuid | no | FK | `vendor_login.id` |
| expires_at | timestamptz | no |  |  |
| last_seen_at | timestamptz | no |  |  |
| revoked_at | timestamptz | yes |  |  |

<a id="er-vendor-management"></a>

# 7.2 Vendor management

```mermaid
erDiagram
  supplier_application {
    uuid id PK
    uuid company_id FK
    uuid link_id FK
    uuid ledger_id FK
    uuid login_id FK
  }
  supplier_application_doc {
    uuid id PK
    uuid application_id FK
  }
  supplier_category {
    uuid company_id PK
    uuid ledger_id PK
    text category PK
  }
  supplier_reg_link {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  vms_announcement {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  vms_announcement_read {
    uuid announcement_id PK
    uuid ledger_id PK
  }
  vms_auction {
    uuid id PK
    uuid company_id FK
    uuid tender_id FK
    uuid awarded_to FK
    uuid order_id FK
    uuid created_by FK
  }
  vms_auction_bid {
    uuid id PK
    uuid auction_id FK
    uuid company_id FK
    uuid ledger_id FK
  }
  vms_auction_bidder {
    uuid auction_id PK
    uuid company_id FK
    uuid ledger_id PK
  }
  vms_bill_match {
    uuid voucher_id PK
    uuid company_id FK
    uuid ledger_id FK
  }
  vms_doc_request {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid doc_id FK
    uuid created_by FK
  }
  vms_epd_request {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid voucher_id FK
    uuid decided_by FK
  }
  vms_epd_setting {
    uuid company_id PK
    uuid bank_ledger_id FK
    uuid discount_ledger_id FK
  }
  vms_invoice {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid po_id FK
    uuid voucher_id FK
    uuid login_id FK
    uuid created_by FK
  }
  vms_kyc_review {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid by_user FK
  }
  vms_match_setting {
    uuid company_id PK
  }
  vms_pay_run {
    uuid id PK
    uuid company_id FK
    uuid bank_ledger_id FK
    uuid epay_batch_id FK
    uuid created_by FK
    uuid approved_by FK
  }
  vms_pay_run_line {
    uuid id PK
    uuid run_id FK
    uuid company_id FK
    uuid ledger_id FK
    uuid voucher_id FK
  }
  vms_payment_hold {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid ledger_id FK
    uuid held_by FK
    uuid released_by FK
  }
  vms_scar {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid closed_by FK
    uuid created_by FK
  }
  vms_setting {
    uuid company_id PK
  }
  vms_supplier_risk {
    uuid company_id PK
    uuid ledger_id PK
    uuid updated_by FK
  }
  vms_tender {
    uuid id PK
    uuid company_id FK
    uuid awarded_to FK
    uuid order_id FK
    uuid created_by FK
  }
  vms_tender_bidder {
    uuid id PK
    uuid company_id FK
    uuid tender_id FK
    uuid ledger_id FK
  }
  vms_tender_notice {
    uuid id PK
    uuid company_id FK
    uuid tender_id FK
    uuid created_by FK
  }
  vms_tender_query {
    uuid id PK
    uuid company_id FK
    uuid tender_id FK
    uuid ledger_id FK
  }
  supplier_application }o--|| supplier_reg_link : "link_id"
  supplier_application_doc }o--|| supplier_application : "application_id"
  vms_announcement_read }o--|| vms_announcement : "announcement_id"
  vms_auction }o--|| vms_tender : "tender_id"
  vms_auction_bid }o--|| vms_auction : "auction_id"
  vms_auction_bidder }o--|| vms_auction : "auction_id"
  vms_pay_run_line }o--|| vms_pay_run : "run_id"
  vms_tender_bidder }o--|| vms_tender : "tender_id"
  vms_tender_notice }o--|| vms_tender : "tender_id"
  vms_tender_query }o--|| vms_tender : "tender_id"
```

Links to tables in other areas: `app_user`, `company`, `epay_batch`, `ledger`, `trade_doc`, `vendor_doc`, `vendor_login`, `voucher`.

## supplier_application

Made in `450_supplier_onboarding.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| link_id | uuid | yes | FK | `supplier_reg_link.id` |
| status_hash | text | yes |  |  |
| firm | text | no |  |  |
| constitution | text | yes |  |  |
| person | text | yes |  |  |
| phone | text | yes |  |  |
| email | text | yes |  |  |
| gstin | text | yes |  |  |
| pan | text | yes |  |  |
| udyam_no | text | yes |  |  |
| msme_type | text | yes |  |  |
| address | text | yes |  |  |
| city | text | yes |  |  |
| pin | text | yes |  |  |
| state_code | text | yes |  |  |
| categories | text[] | no |  |  |
| products | text | yes |  |  |
| turnover | numeric | yes |  |  |
| years | int4 | yes |  |  |
| capacity | text | yes |  |  |
| certifications | text | yes |  |  |
| client_refs | text | yes |  |  |
| bank | jsonb | yes |  |  |
| related | bool | no |  |  |
| related_note | text | yes |  |  |
| coc_accepted_at | timestamptz | yes |  |  |
| status | text | no |  |  |
| step | int4 | no |  |  |
| history | jsonb | no |  |  |
| reason | text | yes |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| login_id | uuid | yes | FK | `vendor_login.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## supplier_application_doc

Made in `450_supplier_onboarding.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| application_id | uuid | no | FK | `supplier_application.id` |
| kind | text | no |  |  |
| name | text | no |  |  |
| mime | text | no |  |  |
| bytes | bytea | no |  |  |
| expires_on | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## supplier_category

Made in `451_supplier_compliance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| ledger_id | uuid | no | PK | `ledger.id` |
| category | text | no | PK |  |
| approved | bool | no |  |  |
| added_at | timestamptz | no |  |  |

## supplier_reg_link

Made in `450_supplier_onboarding.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| token_hash | text | no |  |  |
| firm | text | yes |  |  |
| email | text | yes |  |  |
| expires | date | no |  |  |
| used_at | timestamptz | yes |  |  |
| revoked_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## vms_announcement

Made in `458_supplier_performance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| title | text | no |  |  |
| body | text | no |  |  |
| category | text | yes |  |  |
| from_on | date | no |  |  |
| to_on | date | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## vms_announcement_read

Made in `458_supplier_performance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| announcement_id | uuid | no | PK | `vms_announcement.id` |
| ledger_id | uuid | no | PK | `ledger.id` |
| read_at | timestamptz | no |  |  |

## vms_auction

Made in `455_eauctions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| title | text | no |  |  |
| tender_id | uuid | yes | FK | `vms_tender.id` |
| lines | jsonb | no |  |  |
| ceiling | numeric | no |  |  |
| dec_type | text | no |  |  |
| dec_value | numeric | no |  |  |
| show_l1 | bool | no |  |  |
| start_at | timestamptz | no |  |  |
| end_at | timestamptz | no |  |  |
| extend_mins | int4 | no |  |  |
| max_ext | int4 | no |  |  |
| ext_count | int4 | no |  |  |
| status | text | no |  |  |
| awarded_to | uuid | yes | FK | `ledger.id` |
| order_id | uuid | yes | FK | `trade_doc.id` |
| award_note | text | yes |  |  |
| cancel_note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## vms_auction_bid

Made in `455_eauctions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| auction_id | uuid | no | FK | `vms_auction.id` |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| total | numeric | no |  |  |
| rates | jsonb | no |  |  |
| at | timestamptz | no |  |  |
| by_email | text | yes |  |  |
| extended_to | timestamptz | yes |  |  |

## vms_auction_bidder

Made in `455_eauctions.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| auction_id | uuid | no | PK | `vms_auction.id` |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | PK | `ledger.id` |

## vms_bill_match

Made in `453_three_way_match.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| voucher_id | uuid | no | PK | `voucher.id` |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| result | text | no |  |  |
| lines | jsonb | no |  |  |
| issues | jsonb | no |  |  |
| checked_at | timestamptz | no |  |  |

## vms_doc_request

Made in `451_supplier_compliance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| kind | text | no |  |  |
| note | text | yes |  |  |
| status | text | no |  |  |
| doc_id | uuid | yes | FK | `vendor_doc.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| done_at | timestamptz | yes |  |  |

## vms_epd_request

Made in `457_early_payment.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| bill_name | text | no |  |  |
| bill_date | date | yes |  |  |
| due_date | date | no |  |  |
| amount | numeric | no |  |  |
| pay_on | date | no |  |  |
| days_early | int4 | no |  |  |
| apr | numeric | no |  |  |
| discount | numeric | no |  |  |
| status | text | no |  |  |
| reason | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| login_id | uuid | yes |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## vms_epd_setting

Made in `457_early_payment.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| active | bool | no |  |  |
| apr | numeric | no |  |  |
| min_days | int4 | no |  |  |
| monthly_budget | numeric | yes |  |  |
| bank_ledger_id | uuid | yes | FK | `ledger.id` |
| discount_ledger_id | uuid | yes | FK | `ledger.id` |
| mode | text | no |  |  |
| updated_at | timestamptz | no |  |  |

## vms_invoice

Made in `452_supplier_invoices.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| number | text | no |  |  |
| source | text | no |  |  |
| po_id | uuid | yes | FK | `trade_doc.id` |
| invoice_no | text | no |  |  |
| no_norm | text | no |  |  |
| invoice_date | date | no |  |  |
| irn | text | yes |  |  |
| ack_no | text | yes |  |  |
| ack_date | text | yes |  |  |
| signed_qr | text | yes |  |  |
| einv | jsonb | yes |  |  |
| lines | jsonb | no |  |  |
| taxable | numeric | no |  |  |
| tax | numeric | no |  |  |
| total | numeric | no |  |  |
| file_name | text | yes |  |  |
| file_mime | text | yes |  |  |
| file_data | bytea | yes |  |  |
| checks | jsonb | no |  |  |
| status | text | no |  |  |
| reason | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| login_id | uuid | yes | FK | `vendor_login.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## vms_kyc_review

Made in `451_supplier_compliance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| reviewed_on | date | no |  |  |
| outcome | text | no |  |  |
| note | text | yes |  |  |
| next_due | date | no |  |  |
| by_user | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## vms_match_setting

Made in `453_three_way_match.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| qty_tol_pct | numeric | no |  |  |
| rate_tol_pct | numeric | no |  |  |
| amount_tol | numeric | no |  |  |
| need_grn | bool | no |  |  |
| auto_hold | bool | no |  |  |
| updated_at | timestamptz | no |  |  |

## vms_pay_run

Made in `456_payment_runs.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| due_by | date | no |  |  |
| bank_ledger_id | uuid | no | FK | `ledger.id` |
| mode | text | no |  |  |
| cash_limit | numeric | yes |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| epay_batch_id | uuid | yes | FK | `epay_batch.id` |
| result | jsonb | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| approved_by | uuid | yes | FK | `app_user.id` |
| approved_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## vms_pay_run_line

Made in `456_payment_runs.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| run_id | uuid | no | FK | `vms_pay_run.id` |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| bill_name | text | no |  |  |
| bill_date | date | yes |  |  |
| due_date | date | yes |  |  |
| msme | bool | no |  |  |
| priority | int4 | no |  |  |
| amount | numeric | no |  |  |
| advance | numeric | no |  |  |
| include | bool | no |  |  |
| reason | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |

## vms_payment_hold

Made in `453_three_way_match.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| voucher_id | uuid | no | FK | `voucher.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| source | text | no |  |  |
| reason | text | no |  |  |
| status | text | no |  |  |
| held_by | uuid | yes | FK | `app_user.id` |
| held_at | timestamptz | no |  |  |
| released_by | uuid | yes | FK | `app_user.id` |
| released_at | timestamptz | yes |  |  |
| release_note | text | yes |  |  |

## vms_scar

Made in `458_supplier_performance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| ledger_id | uuid | no | FK | `ledger.id` |
| title | text | no |  |  |
| issue | text | no |  |  |
| source | text | no |  |  |
| ref | text | yes |  |  |
| due_on | date | no |  |  |
| status | text | no |  |  |
| root_cause | text | yes |  |  |
| action | text | yes |  |  |
| action_by | date | yes |  |  |
| responded_at | timestamptz | yes |  |  |
| responded_by | text | yes |  |  |
| rounds | int4 | no |  |  |
| close_note | text | yes |  |  |
| closed_by | uuid | yes | FK | `app_user.id` |
| closed_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## vms_setting

Made in `450_supplier_onboarding.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| steps | int4 | no |  |  |
| coc_text | text | yes |  |  |
| categories | text[] | no |  |  |
| updated_at | timestamptz | no |  |  |

## vms_supplier_risk

Made in `451_supplier_compliance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| ledger_id | uuid | no | PK | `ledger.id` |
| gstin_status | text | yes |  |  |
| gstin_checked_on | date | yes |  |  |
| rating_override | text | yes |  |  |
| override_note | text | yes |  |  |
| updated_by | uuid | yes | FK | `app_user.id` |
| updated_at | timestamptz | no |  |  |

## vms_tender

Made in `454_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| title | text | no |  |  |
| scope | text | yes |  |  |
| lines | jsonb | no |  |  |
| kind | text | no |  |  |
| criteria | jsonb | no |  |  |
| category | text | yes |  |  |
| emd_amount | numeric | no |  |  |
| terms | text | yes |  |  |
| bid_due | timestamptz | no |  |  |
| opening_at | timestamptz | no |  |  |
| openers | int4 | no |  |  |
| status | text | no |  |  |
| tech_open_by | jsonb | no |  |  |
| com_open_by | jsonb | no |  |  |
| awarded_to | uuid | yes | FK | `ledger.id` |
| order_id | uuid | yes | FK | `trade_doc.id` |
| award_note | text | yes |  |  |
| cancel_note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| published_at | timestamptz | yes |  |  |

## vms_tender_bidder

Made in `454_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| tender_id | uuid | no | FK | `vms_tender.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| status | text | no |  |  |
| tech | jsonb | yes |  |  |
| file_name | text | yes |  |  |
| file_mime | text | yes |  |  |
| file_data | bytea | yes |  |  |
| commercial | jsonb | yes |  |  |
| bid_hash | text | yes |  |  |
| submitted_at | timestamptz | yes |  |  |
| submitted_by | text | yes |  |  |
| tech_result | text | yes |  |  |
| tech_note | text | yes |  |  |
| emd_status | text | no |  |  |
| emd_ref | text | yes |  |  |
| emd_on | date | yes |  |  |

## vms_tender_notice

Made in `454_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| tender_id | uuid | no | FK | `vms_tender.id` |
| text | text | no |  |  |
| old_due | timestamptz | yes |  |  |
| new_due | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## vms_tender_query

Made in `454_tenders.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| tender_id | uuid | no | FK | `vms_tender.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| question | text | no |  |  |
| answer | text | yes |  |  |
| asked_at | timestamptz | no |  |  |
| answered_at | timestamptz | yes |  |  |

<a id="er-helpdesk"></a>

# 8.1 Helpdesk

```mermaid
erDiagram
  hd_canned {
    uuid id PK
    uuid company_id FK
    uuid team_id FK
  }
  hd_contact_link {
    uuid id PK
    uuid company_id FK
    uuid customer_id FK
    uuid created_by FK
  }
  hd_holiday {
    uuid company_id PK
    date day PK
  }
  hd_inbound {
    uuid id PK
    uuid company_id FK
    uuid ticket_id FK
  }
  hd_kb_article {
    uuid id PK
    uuid company_id FK
    uuid category_id FK
    uuid created_by FK
    uuid updated_by FK
  }
  hd_kb_category {
    uuid id PK
    uuid company_id FK
  }
  hd_message {
    uuid id PK
    uuid ticket_id FK
    uuid user_id FK
  }
  hd_outbound {
    uuid id PK
    uuid ticket_id FK
  }
  hd_plan {
    uuid id PK
    uuid company_id FK
    uuid customer_id FK
    uuid sla_id FK
    uuid contract_id FK
    uuid created_by FK
  }
  hd_plan_bill {
    uuid id PK
    uuid plan_id FK
    uuid voucher_id FK
  }
  hd_rule {
    uuid id PK
    uuid company_id FK
  }
  hd_setting {
    uuid company_id PK
    uuid bill_item_id FK
  }
  hd_sla {
    uuid id PK
    uuid company_id FK
    uuid customer_id FK
    uuid escalate_l2 FK
  }
  hd_team {
    uuid id PK
    uuid company_id FK
    uuid escalate_to FK
    uuid last_user FK
  }
  hd_team_member {
    uuid team_id PK
    uuid user_id PK
  }
  hd_ticket {
    uuid id PK
    uuid company_id FK
    uuid team_id FK
    uuid agent_id FK
    uuid customer_id FK
    uuid item_id FK
    uuid warranty_id FK
    uuid contract_id FK
    uuid sla_id FK
    uuid merged_into FK
    uuid service_ticket_id FK
    uuid created_by FK
    uuid plan_id FK
  }
  hd_canned }o--|| hd_team : "team_id"
  hd_inbound }o--|| hd_ticket : "ticket_id"
  hd_kb_article }o--|| hd_kb_category : "category_id"
  hd_message }o--|| hd_ticket : "ticket_id"
  hd_outbound }o--|| hd_ticket : "ticket_id"
  hd_plan }o--|| hd_sla : "sla_id"
  hd_plan_bill }o--|| hd_plan : "plan_id"
  hd_team_member }o--|| hd_team : "team_id"
  hd_ticket }o--|| hd_team : "team_id"
  hd_ticket }o--|| hd_sla : "sla_id"
  hd_ticket }o--|| hd_ticket : "merged_into"
  hd_ticket }o--|| hd_plan : "plan_id"
```

Links to tables in other areas: `app_user`, `company`, `item`, `ledger`, `service_contract`, `service_ticket`, `voucher`, `warranty`.

## hd_canned

Made in `850_helpdesk.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| title | text | no |  |  |
| body | text | no |  |  |
| team_id | uuid | yes | FK | `hd_team.id` |
| uses | int4 | no |  |  |
| created_at | timestamptz | no |  |  |

## hd_contact_link

Made in `851_helpdesk_portal_kb.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| customer_id | uuid | yes | FK | `ledger.id` |
| name | text | no |  |  |
| email | text | yes |  |  |
| phone | text | yes |  |  |
| token_hash | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| last_seen_at | timestamptz | yes |  |  |
| revoked_at | timestamptz | yes |  |  |

## hd_holiday

Made in `850_helpdesk.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| day | date | no | PK |  |
| name | text | no |  |  |

## hd_inbound

Made in `851_helpdesk_portal_kb.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| channel | text | no |  |  |
| sender | text | no |  |  |
| subject | text | yes |  |  |
| body | text | no |  |  |
| ticket_id | uuid | yes | FK | `hd_ticket.id` |
| outcome | text | no |  |  |
| note | text | yes |  |  |
| received_at | timestamptz | no |  |  |

## hd_kb_article

Made in `851_helpdesk_portal_kb.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| category_id | uuid | yes | FK | `hd_kb_category.id` |
| title | text | no |  |  |
| body | text | no |  |  |
| status | text | no |  |  |
| visibility | text | no |  |  |
| tags | text[] | no |  |  |
| views | int4 | no |  |  |
| helpful | int4 | no |  |  |
| not_helpful | int4 | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| updated_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## hd_kb_category

Made in `851_helpdesk_portal_kb.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| sort | int4 | no |  |  |

## hd_message

Made in `850_helpdesk.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| ticket_id | uuid | no | FK | `hd_ticket.id` |
| kind | text | no |  |  |
| body | text | no |  |  |
| user_id | uuid | yes | FK | `app_user.id` |
| author | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## hd_outbound

Made in `851_helpdesk_portal_kb.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| ticket_id | uuid | no | FK | `hd_ticket.id` |
| to_addr | text | no |  |  |
| subject | text | no |  |  |
| status | text | no |  |  |
| error | text | yes |  |  |
| sent_at | timestamptz | no |  |  |

## hd_plan

Made in `853_helpdesk_plans.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| customer_id | uuid | no | FK | `ledger.id` |
| name | text | no |  |  |
| kind | text | no |  |  |
| quantity | numeric | no |  |  |
| period | text | no |  |  |
| from_date | date | no |  |  |
| to_date | date | no |  |  |
| sla_id | uuid | yes | FK | `hd_sla.id` |
| contract_id | uuid | yes | FK | `service_contract.id` |
| overage_rate | numeric | no |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## hd_plan_bill

Made in `853_helpdesk_plans.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| plan_id | uuid | no | FK | `hd_plan.id` |
| period_from | date | no |  |  |
| qty | numeric | no |  |  |
| amount | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |

## hd_rule

Made in `850_helpdesk.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| event | text | no |  |  |
| conditions | jsonb | no |  |  |
| actions | jsonb | no |  |  |
| sort | int4 | no |  |  |
| active | bool | no |  |  |
| runs | int4 | no |  |  |
| created_at | timestamptz | no |  |  |

## hd_setting

Made in `850_helpdesk.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| prefix | text | no |  |  |
| hours | jsonb | no |  |  |
| always_open | bool | no |  |  |
| auto_close_days | int4 | no |  |  |
| updated_at | timestamptz | no |  |  |
| public_key | text | yes |  |  |
| intake_hash | text | yes |  |  |
| email_replies | bool | no |  |  |
| portal_on | bool | no |  |  |
| csat_on | bool | no |  |  |
| site_url | text | yes |  |  |
| hour_rate | numeric | no |  |  |
| bill_item_id | uuid | yes | FK | `item.id` |

## hd_sla

Made in `850_helpdesk.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| targets | jsonb | no |  |  |
| customer_id | uuid | yes | FK | `ledger.id` |
| for_amc | bool | no |  |  |
| is_default | bool | no |  |  |
| escalate_l2 | uuid | yes | FK | `app_user.id` |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## hd_team

Made in `850_helpdesk.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| assign_mode | text | no |  |  |
| escalate_to | uuid | yes | FK | `app_user.id` |
| last_user | uuid | yes | FK | `app_user.id` |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## hd_team_member

Made in `850_helpdesk.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| team_id | uuid | no | PK | `hd_team.id` |
| user_id | uuid | no | PK | `app_user.id` |
| active | bool | no |  |  |

## hd_ticket

Made in `850_helpdesk.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| subject | text | no |  |  |
| description | text | yes |  |  |
| channel | text | no |  |  |
| status | text | no |  |  |
| priority | text | no |  |  |
| type | text | no |  |  |
| category | text | yes |  |  |
| tags | text[] | no |  |  |
| team_id | uuid | yes | FK | `hd_team.id` |
| agent_id | uuid | yes | FK | `app_user.id` |
| customer_id | uuid | yes | FK | `ledger.id` |
| contact_name | text | yes |  |  |
| contact_email | text | yes |  |  |
| contact_phone | text | yes |  |  |
| item_id | uuid | yes | FK | `item.id` |
| serial_no | text | yes |  |  |
| cover | text | yes |  |  |
| warranty_id | uuid | yes | FK | `warranty.id` |
| contract_id | uuid | yes | FK | `service_contract.id` |
| sla_id | uuid | yes | FK | `hd_sla.id` |
| first_due_at | timestamptz | yes |  |  |
| resolve_due_at | timestamptz | yes |  |  |
| first_response_at | timestamptz | yes |  |  |
| resolved_at | timestamptz | yes |  |  |
| closed_at | timestamptz | yes |  |  |
| paused_at | timestamptz | yes |  |  |
| paused_minutes | int4 | no |  |  |
| first_breached | bool | no |  |  |
| resolve_breached | bool | no |  |  |
| escalation | int4 | no |  |  |
| merged_into | uuid | yes | FK | `hd_ticket.id` |
| service_ticket_id | uuid | yes | FK | `service_ticket.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |
| csat | int2 | yes |  |  |
| csat_comment | text | yes |  |  |
| csat_at | timestamptz | yes |  |  |
| csat_token_hash | text | yes |  |  |
| plan_id | uuid | yes | FK | `hd_plan.id` |

<a id="er-timesheets"></a>

# 8.2 Timesheets

```mermaid
erDiagram
  tsx_setting {
    uuid company_id PK
    uuid approver_id FK
  }
  tsx_timer {
    uuid company_id PK
    uuid user_id PK
    uuid project_id FK
    uuid task_id FK
    uuid ticket_id FK
  }
  tsx_week {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
    uuid decided_by FK
  }
```

Links to tables in other areas: `app_user`, `company`, `hd_ticket`, `project`, `project_task`.

## tsx_setting

Made in `854_timesheets.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| activities | text[] | no |  |  |
| week_hours | numeric | no |  |  |
| approvals | bool | no |  |  |
| approver_id | uuid | yes | FK | `app_user.id` |
| updated_at | timestamptz | no |  |  |

## tsx_timer

Made in `854_timesheets.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| user_id | uuid | no | PK | `app_user.id` |
| project_id | uuid | yes | FK | `project.id` |
| task_id | uuid | yes | FK | `project_task.id` |
| ticket_id | uuid | yes | FK | `hd_ticket.id` |
| activity | text | yes |  |  |
| note | text | yes |  |  |
| billable | bool | no |  |  |
| started_at | timestamptz | no |  |  |

## tsx_week

Made in `854_timesheets.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| user_id | uuid | no | FK | `app_user.id` |
| week_start | date | no |  |  |
| status | text | no |  |  |
| hours | numeric | no |  |  |
| submitted_at | timestamptz | no |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| note | text | yes |  |  |

<a id="er-marketing"></a>

# 9.1 Marketing

```mermaid
erDiagram
  mkt_campaign {
    uuid id PK
    uuid company_id FK
    uuid template_id FK
    uuid template_b_id FK
    uuid provider_id FK
    uuid crm_campaign_id FK
    uuid approved_by FK
    uuid launched_by FK
    uuid created_by FK
  }
  mkt_click {
    int8 id PK
    uuid message_id FK
  }
  mkt_consent_log {
    int8 id PK
    uuid company_id FK
    uuid contact_id FK
    uuid by_user FK
  }
  mkt_contact {
    uuid id PK
    uuid company_id FK
    bpchar state_code FK
    uuid lead_id FK
    uuid ledger_id FK
    uuid crm_contact_id FK
  }
  mkt_form {
    uuid id PK
    uuid company_id FK
    uuid list_id FK
    uuid created_by FK
  }
  mkt_form_entry {
    uuid id PK
    uuid form_id FK
    uuid contact_id FK
  }
  mkt_journey {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  mkt_journey_run {
    uuid id PK
    uuid journey_id FK
    uuid contact_id FK
    uuid last_message_id FK
  }
  mkt_list {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  mkt_list_member {
    uuid list_id PK
    uuid contact_id PK
  }
  mkt_message {
    uuid id PK
    uuid company_id FK
    uuid contact_id FK
    uuid provider_id FK
    uuid template_id FK
    uuid campaign_id FK
    uuid journey_id FK
    uuid created_by FK
  }
  mkt_provider {
    uuid id PK
    uuid company_id FK
  }
  mkt_setting {
    uuid company_id PK
  }
  mkt_suppression {
    uuid company_id PK
    text kind PK
    text value PK
    text channel PK
  }
  mkt_survey {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  mkt_survey_answer {
    uuid id PK
    uuid survey_id FK
    uuid contact_id FK
  }
  mkt_template {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  mkt_campaign }o--|| mkt_template : "template_id"
  mkt_campaign }o--|| mkt_template : "template_b_id"
  mkt_campaign }o--|| mkt_provider : "provider_id"
  mkt_click }o--|| mkt_message : "message_id"
  mkt_consent_log }o--|| mkt_contact : "contact_id"
  mkt_form }o--|| mkt_list : "list_id"
  mkt_form_entry }o--|| mkt_form : "form_id"
  mkt_form_entry }o--|| mkt_contact : "contact_id"
  mkt_journey_run }o--|| mkt_journey : "journey_id"
  mkt_journey_run }o--|| mkt_contact : "contact_id"
  mkt_journey_run }o--|| mkt_message : "last_message_id"
  mkt_list_member }o--|| mkt_contact : "contact_id"
  mkt_list_member }o--|| mkt_list : "list_id"
  mkt_message }o--|| mkt_journey : "journey_id"
  mkt_message }o--|| mkt_contact : "contact_id"
  mkt_message }o--|| mkt_provider : "provider_id"
  mkt_message }o--|| mkt_template : "template_id"
  mkt_message }o--|| mkt_campaign : "campaign_id"
  mkt_survey_answer }o--|| mkt_survey : "survey_id"
  mkt_survey_answer }o--|| mkt_contact : "contact_id"
```

Links to tables in other areas: `app_user`, `company`, `crm_campaign`, `crm_contact`, `lead`, `ledger`, `state`.

## mkt_campaign

Made in `601_marketing_campaigns.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| name | text | no |  |  |
| channel | text | no |  |  |
| template_id | uuid | no | FK | `mkt_template.id` |
| template_b_id | uuid | yes | FK | `mkt_template.id` |
| ab_percent | int4 | no |  |  |
| ab_metric | text | no |  |  |
| ab_hours | int4 | no |  |  |
| ab_winner | text | yes |  |  |
| list_ids | uuid[] | no |  |  |
| exclude_list_ids | uuid[] | no |  |  |
| provider_id | uuid | yes | FK | `mkt_provider.id` |
| promo | bool | no |  |  |
| crm_campaign_id | uuid | yes | FK | `crm_campaign.id` |
| attribution_days | int4 | no |  |  |
| other_cost | numeric | no |  |  |
| base_url | text | yes |  |  |
| scheduled_at | timestamptz | yes |  |  |
| status | text | no |  |  |
| approved_by | uuid | yes | FK | `app_user.id` |
| approved_at | timestamptz | yes |  |  |
| launched_by | uuid | yes | FK | `app_user.id` |
| launched_at | timestamptz | yes |  |  |
| finished_at | timestamptz | yes |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## mkt_click

Made in `601_marketing_campaigns.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int8 | no | PK |  |
| message_id | uuid | no | FK | `mkt_message.id` |
| url | text | no |  |  |
| at | timestamptz | no |  |  |

## mkt_consent_log

Made in `600_marketing_audience.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int8 | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| contact_id | uuid | yes | FK | `mkt_contact.id` |
| address | text | no |  |  |
| channel | text | no |  |  |
| value | text | no |  |  |
| source | text | no |  |  |
| proof | text | yes |  |  |
| by_user | uuid | yes | FK | `app_user.id` |
| at | timestamptz | no |  |  |

## mkt_contact

Made in `600_marketing_audience.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| firm | text | yes |  |  |
| email | text | yes |  |  |
| phone | text | yes |  |  |
| city | text | yes |  |  |
| state_code | bpchar | yes | FK | `state.code` |
| language | text | no |  |  |
| birthday | date | yes |  |  |
| anniversary | date | yes |  |  |
| tags | text[] | no |  |  |
| source | text | no |  |  |
| lead_id | uuid | yes | FK | `lead.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| crm_contact_id | uuid | yes | FK | `crm_contact.id` |
| consent_email | text | no |  |  |
| consent_sms | text | no |  |  |
| consent_whatsapp | text | no |  |  |
| email_status | text | no |  |  |
| phone_status | text | no |  |  |
| unsub_token | text | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## mkt_form

Made in `602_marketing_surveys_forms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| title | text | no |  |  |
| intro | text | yes |  |  |
| thanks | text | yes |  |  |
| fields | jsonb | no |  |  |
| consents | jsonb | no |  |  |
| consent_text | text | yes |  |  |
| list_id | uuid | yes | FK | `mkt_list.id` |
| tags | text[] | no |  |  |
| double_optin | bool | no |  |  |
| status | text | no |  |  |
| token | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## mkt_form_entry

Made in `602_marketing_surveys_forms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| form_id | uuid | no | FK | `mkt_form.id` |
| contact_id | uuid | yes | FK | `mkt_contact.id` |
| data | jsonb | no |  |  |
| consents | text[] | no |  |  |
| confirm_token | text | yes |  |  |
| confirmed_at | timestamptz | yes |  |  |
| ip_hash | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## mkt_journey

Made in `601_marketing_campaigns.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| trigger | text | no |  |  |
| trigger_value | text | yes |  |  |
| steps | jsonb | no |  |  |
| status | text | no |  |  |
| re_enter | bool | no |  |  |
| provider_ids | jsonb | no |  |  |
| activated_at | timestamptz | yes |  |  |
| checked_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## mkt_journey_run

Made in `601_marketing_campaigns.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| journey_id | uuid | no | FK | `mkt_journey.id` |
| contact_id | uuid | no | FK | `mkt_contact.id` |
| step | int4 | no |  |  |
| next_at | timestamptz | no |  |  |
| status | text | no |  |  |
| last_message_id | uuid | yes | FK | `mkt_message.id` |
| log | jsonb | no |  |  |
| started_at | timestamptz | no |  |  |
| ended_at | timestamptz | yes |  |  |

## mkt_list

Made in `600_marketing_audience.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| kind | text | no |  |  |
| rules | jsonb | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## mkt_list_member

Made in `600_marketing_audience.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| list_id | uuid | no | PK | `mkt_list.id` |
| contact_id | uuid | no | PK | `mkt_contact.id` |
| added_at | timestamptz | no |  |  |

## mkt_message

Made in `600_marketing_audience.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| contact_id | uuid | yes | FK | `mkt_contact.id` |
| channel | text | no |  |  |
| provider_id | uuid | yes | FK | `mkt_provider.id` |
| template_id | uuid | yes | FK | `mkt_template.id` |
| campaign_id | uuid | yes | FK | `mkt_campaign.id` |
| journey_id | uuid | yes | FK | `mkt_journey.id` |
| variant | text | yes |  |  |
| to_addr | text | no |  |  |
| subject | text | yes |  |  |
| body | text | no |  |  |
| is_test | bool | no |  |  |
| status | text | no |  |  |
| skip_reason | text | yes |  |  |
| provider_ref | text | yes |  |  |
| error | text | yes |  |  |
| track_token | text | no |  |  |
| cost_inr | numeric | no |  |  |
| send_after | timestamptz | yes |  |  |
| sent_at | timestamptz | yes |  |  |
| delivered_at | timestamptz | yes |  |  |
| read_at | timestamptz | yes |  |  |
| opened_at | timestamptz | yes |  |  |
| clicked_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| links | jsonb | no |  |  |

## mkt_provider

Made in `600_marketing_audience.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| channel | text | no |  |  |
| kind | text | no |  |  |
| name | text | no |  |  |
| config | jsonb | no |  |  |
| secret | bytea | yes |  |  |
| rate_inr | numeric | no |  |  |
| is_default | bool | no |  |  |
| active | bool | no |  |  |
| hook_token | text | no |  |  |
| last_test_at | timestamptz | yes |  |  |
| last_test_ok | bool | yes |  |  |
| last_test_msg | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## mkt_setting

Made in `600_marketing_audience.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| sender_name | text | yes |  |  |
| postal_address | text | yes |  |  |
| quiet_from | time | no |  |  |
| quiet_to | time | no |  |  |
| freq_cap_week | int4 | no |  |  |
| email_needs_consent | bool | no |  |  |
| stop_words | text | no |  |  |
| dlt_entity_id | text | yes |  |  |
| double_optin | bool | no |  |  |
| updated_at | timestamptz | no |  |  |
| approval_above | int4 | no |  |  |

## mkt_suppression

Made in `600_marketing_audience.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| kind | text | no | PK |  |
| value | text | no | PK |  |
| channel | text | no | PK |  |
| reason | text | no |  |  |
| at | timestamptz | no |  |  |

## mkt_survey

Made in `602_marketing_surveys_forms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| kind | text | no |  |  |
| title | text | no |  |  |
| intro | text | yes |  |  |
| thanks | text | yes |  |  |
| questions | jsonb | no |  |  |
| status | text | no |  |  |
| token | text | no |  |  |
| closes_on | date | yes |  |  |
| tag_answered | text | yes |  |  |
| detractor_task | bool | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## mkt_survey_answer

Made in `602_marketing_surveys_forms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| survey_id | uuid | no | FK | `mkt_survey.id` |
| contact_id | uuid | yes | FK | `mkt_contact.id` |
| answers | jsonb | no |  |  |
| score | int4 | yes |  |  |
| comment | text | yes |  |  |
| ip_hash | text | yes |  |  |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## mkt_template

Made in `600_marketing_audience.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| channel | text | no |  |  |
| name | text | no |  |  |
| language | text | no |  |  |
| subject | text | yes |  |  |
| preheader | text | yes |  |  |
| blocks | jsonb | no |  |  |
| body | text | no |  |  |
| sms_type | text | yes |  |  |
| dlt_template_id | text | yes |  |  |
| sms_header | text | yes |  |  |
| wa_name | text | yes |  |  |
| wa_category | text | yes |  |  |
| wa_status | text | yes |  |  |
| buttons | jsonb | no |  |  |
| archived | bool | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |
| wa_header_type | text | no |  |  |
| wa_header_text | text | yes |  |  |
| wa_footer | text | yes |  |  |
| wa_meta_id | text | yes |  |  |
| wa_reject_reason | text | yes |  |  |
| wa_synced_at | timestamptz | yes |  |  |

<a id="er-whatsapp"></a>

# 10.1 WhatsApp

```mermaid
erDiagram
  wa_auto_rule {
    uuid id PK
    uuid company_id FK
  }
  wa_catalog {
    uuid company_id PK
    uuid item_id PK
  }
  wa_conversation {
    uuid id PK
    uuid company_id FK
    uuid provider_id FK
    uuid contact_id FK
    uuid ledger_id FK
    uuid employee_id FK
    uuid user_id FK
    uuid assigned_to FK
  }
  wa_message {
    uuid id PK
    uuid company_id FK
    uuid conversation_id FK
    uuid template_id FK
    uuid provider_id FK
    uuid by_user FK
  }
  wa_number {
    uuid provider_id PK
    uuid company_id FK
  }
  wa_order {
    uuid id PK
    uuid company_id FK
    uuid conversation_id FK
    uuid ledger_id FK
    uuid sales_order_id FK
    uuid by_user FK
  }
  wa_otp {
    uuid id PK
    uuid company_id FK
  }
  wa_pay_link {
    uuid id PK
    uuid company_id FK
    uuid conversation_id FK
    uuid ledger_id FK
    uuid order_id FK
    uuid receipt_id FK
    uuid by_user FK
  }
  wa_purpose {
    uuid company_id PK
    text purpose PK
    uuid template_id FK
    uuid provider_id FK
  }
  wa_quick_reply {
    uuid id PK
    uuid company_id FK
  }
  wa_setting {
    uuid company_id PK
  }
  wa_message }o--|| wa_conversation : "conversation_id"
  wa_order }o--|| wa_conversation : "conversation_id"
  wa_pay_link }o--|| wa_order : "order_id"
  wa_pay_link }o--|| wa_conversation : "conversation_id"
```

Links to tables in other areas: `app_user`, `company`, `employee`, `item`, `ledger`, `mkt_contact`, `mkt_provider`, `mkt_template`, `trade_doc`, `voucher`.

## wa_auto_rule

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| keywords | text | no |  |  |
| match | text | no |  |  |
| action | text | no |  |  |
| reply | text | yes |  |  |
| active | bool | no |  |  |
| sort | int4 | no |  |  |
| hits | int4 | no |  |  |
| created_at | timestamptz | no |  |  |

## wa_catalog

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| item_id | uuid | no | PK | `item.id` |
| code | text | no |  |  |
| price | numeric | yes |  |  |
| active | bool | no |  |  |

## wa_conversation

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| provider_id | uuid | yes | FK | `mkt_provider.id` |
| phone | text | no |  |  |
| name | text | yes |  |  |
| contact_id | uuid | yes | FK | `mkt_contact.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| employee_id | uuid | yes | FK | `employee.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| lead_id | uuid | yes |  |  |
| ticket_id | uuid | yes |  |  |
| status | text | no |  |  |
| assigned_to | uuid | yes | FK | `app_user.id` |
| labels | text[] | no |  |  |
| unread | int4 | no |  |  |
| last_in_at | timestamptz | yes |  |  |
| last_msg_at | timestamptz | no |  |  |
| last_text | text | yes |  |  |
| first_reply_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## wa_message

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| conversation_id | uuid | no | FK | `wa_conversation.id` |
| dir | text | no |  |  |
| kind | text | no |  |  |
| body | text | no |  |  |
| media | jsonb | yes |  |  |
| template_id | uuid | yes | FK | `mkt_template.id` |
| purpose | text | yes |  |  |
| ref_table | text | yes |  |  |
| ref_id | uuid | yes |  |  |
| category | text | yes |  |  |
| status | text | no |  |  |
| provider_id | uuid | yes | FK | `mkt_provider.id` |
| provider_ref | text | yes |  |  |
| error | text | yes |  |  |
| cost_inr | numeric | no |  |  |
| free | bool | no |  |  |
| by_user | uuid | yes | FK | `app_user.id` |
| by_bot | bool | no |  |  |
| sent_at | timestamptz | yes |  |  |
| delivered_at | timestamptz | yes |  |  |
| read_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## wa_number

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| provider_id | uuid | no | PK | `mkt_provider.id` |
| company_id | uuid | no | FK | `company.id` |
| display_phone | text | yes |  |  |
| verified_name | text | yes |  |  |
| quality | text | no |  |  |
| tier | text | yes |  |  |
| name_status | text | yes |  |  |
| team | text | yes |  |  |
| synced_at | timestamptz | yes |  |  |

## wa_order

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| conversation_id | uuid | no | FK | `wa_conversation.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| number | text | no |  |  |
| lines | jsonb | no |  |  |
| total | numeric | no |  |  |
| status | text | no |  |  |
| sales_order_id | uuid | yes | FK | `trade_doc.id` |
| note | text | yes |  |  |
| by_user | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## wa_otp

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| phone | text | no |  |  |
| purpose | text | no |  |  |
| code_hash | text | no |  |  |
| tries | int4 | no |  |  |
| expires_at | timestamptz | no |  |  |
| used_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## wa_pay_link

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| conversation_id | uuid | yes | FK | `wa_conversation.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| order_id | uuid | yes | FK | `wa_order.id` |
| bill_name | text | yes |  |  |
| amount | numeric | no |  |  |
| note | text | yes |  |  |
| kind | text | no |  |  |
| token_hash | text | no |  |  |
| gateway_ref | text | yes |  |  |
| status | text | no |  |  |
| utr | text | yes |  |  |
| paid_on | date | yes |  |  |
| receipt_id | uuid | yes | FK | `voucher.id` |
| expires_on | date | no |  |  |
| by_user | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## wa_purpose

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| purpose | text | no | PK |  |
| template_id | uuid | yes | FK | `mkt_template.id` |
| provider_id | uuid | yes | FK | `mkt_provider.id` |

## wa_quick_reply

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| shortcut | text | no |  |  |
| text | text | no |  |  |

## wa_setting

Made in `1200_whatsapp.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| hours | jsonb | no |  |  |
| holidays | date[] | no |  |  |
| welcome_on | bool | no |  |  |
| welcome_text | text | no |  |  |
| away_on | bool | no |  |  |
| away_text | text | no |  |  |
| menu_on | bool | no |  |  |
| route_unknown | text | no |  |  |
| ticket_words | text | no |  |  |
| assign_mode | text | no |  |  |
| assign_users | uuid[] | no |  |  |
| last_assigned | uuid | yes |  |  |
| portal_link_days | int4 | no |  |  |
| rates | jsonb | no |  |  |
| free_service | int4 | no |  |  |
| monthly_limit | numeric | no |  |  |
| alert_pct | int4 | no |  |  |
| pay_kind | text | no |  |  |
| razorpay_key_id | text | yes |  |  |
| razorpay_secret | bytea | yes |  |  |
| updated_at | timestamptz | no |  |  |

<a id="er-equipment-rental"></a>

# 11.1 Equipment rental

```mermaid
erDiagram
  rent_bill {
    uuid id PK
    uuid company_id FK
    uuid booking_id FK
    uuid voucher_id FK
  }
  rent_booking {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    text site_state FK
    uuid created_by FK
  }
  rent_booking_line {
    uuid id PK
    uuid booking_id FK
    uuid rent_item_id FK
  }
  rent_deposit {
    uuid id PK
    uuid company_id FK
    uuid booking_id FK
    uuid voucher_id FK
  }
  rent_item {
    uuid id PK
    uuid company_id FK
    text uqc FK
    uuid item_id FK
  }
  rent_move {
    uuid id PK
    uuid company_id FK
    uuid booking_id FK
    uuid created_by FK
  }
  rent_move_line {
    uuid id PK
    uuid move_id FK
    uuid line_id FK
    uuid unit_id FK
  }
  rent_rate {
    uuid id PK
    uuid rent_item_id FK
    uuid ledger_id FK
  }
  rent_request {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid booking_id FK
    text state_code FK
    uuid result_booking_id FK
    uuid handled_by FK
  }
  rent_setting {
    uuid company_id PK
    uuid deposit_ledger_id FK
  }
  rent_unit {
    uuid id PK
    uuid company_id FK
    uuid rent_item_id FK
    uuid godown_id FK
    uuid hired_from FK
  }
  rent_bill }o--|| rent_booking : "booking_id"
  rent_booking_line }o--|| rent_booking : "booking_id"
  rent_booking_line }o--|| rent_item : "rent_item_id"
  rent_deposit }o--|| rent_booking : "booking_id"
  rent_move }o--|| rent_booking : "booking_id"
  rent_move_line }o--|| rent_unit : "unit_id"
  rent_move_line }o--|| rent_move : "move_id"
  rent_move_line }o--|| rent_booking_line : "line_id"
  rent_rate }o--|| rent_item : "rent_item_id"
  rent_request }o--|| rent_booking : "booking_id"
  rent_request }o--|| rent_booking : "result_booking_id"
  rent_unit }o--|| rent_item : "rent_item_id"
```

Links to tables in other areas: `app_user`, `company`, `godown`, `item`, `ledger`, `state`, `uqc`, `voucher`.

## rent_bill

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| booking_id | uuid | no | FK | `rent_booking.id` |
| from_on | date | no |  |  |
| to_on | date | no |  |  |
| amount | numeric | no |  |  |
| detail | jsonb | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| is_final | bool | no |  |  |
| created_at | timestamptz | no |  |  |
| number | text | yes |  |  |

## rent_booking

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| status | text | no |  |  |
| ledger_id | uuid | no | FK | `ledger.id` |
| site | text | yes |  |  |
| site_address | text | yes |  |  |
| site_state | text | yes | FK | `state.code` |
| contact | text | yes |  |  |
| start_on | date | no |  |  |
| end_on | date | no |  |  |
| hold_until | date | yes |  |  |
| billing | text | no |  |  |
| deposit_due | numeric | no |  |  |
| transport | numeric | no |  |  |
| notes | text | yes |  |  |
| reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| confirmed_at | timestamptz | yes |  |  |

## rent_booking_line

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| booking_id | uuid | no | FK | `rent_booking.id` |
| line_no | int4 | no |  |  |
| rent_item_id | uuid | no | FK | `rent_item.id` |
| qty | numeric | no |  |  |
| period | text | no |  |  |
| rate | numeric | no |  |  |

## rent_deposit

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| booking_id | uuid | no | FK | `rent_booking.id` |
| kind | text | no |  |  |
| date | date | no |  |  |
| amount | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## rent_item

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| category | text | yes |  |  |
| track | text | no |  |  |
| uqc | text | no | FK | `uqc.code` |
| qty_owned | numeric | no |  |  |
| sac | text | no |  |  |
| gst_rate | numeric | no |  |  |
| replacement_value | numeric | yes |  |  |
| deposit_each | numeric | no |  |  |
| min_days | int4 | no |  |  |
| hours_per_day | numeric | yes |  |  |
| item_id | uuid | yes | FK | `item.id` |
| kit_of | jsonb | no |  |  |
| notes | text | yes |  |  |
| is_active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## rent_move

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| booking_id | uuid | no | FK | `rent_booking.id` |
| number | text | no |  |  |
| kind | text | no |  |  |
| date | date | no |  |  |
| vehicle | text | yes |  |  |
| driver | text | yes |  |  |
| ewb_no | text | yes |  |  |
| charge | numeric | no |  |  |
| received_by | text | yes |  |  |
| notes | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| swap | bool | no |  |  |

## rent_move_line

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| move_id | uuid | no | FK | `rent_move.id` |
| line_id | uuid | no | FK | `rent_booking_line.id` |
| unit_id | uuid | yes | FK | `rent_unit.id` |
| qty | numeric | no |  |  |
| meter | numeric | yes |  |  |
| condition | text | yes |  |  |
| charge | numeric | no |  |  |
| note | text | yes |  |  |
| hours | numeric | yes |  |  |

## rent_rate

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| rent_item_id | uuid | no | FK | `rent_item.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| period | text | no |  |  |
| rate | numeric | no |  |  |

## rent_request

Made in `703_rental_requests.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| kind | text | no |  |  |
| source | text | no |  |  |
| status | text | no |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| booking_id | uuid | yes | FK | `rent_booking.id` |
| name | text | yes |  |  |
| contact_name | text | yes |  |  |
| phone | text | yes |  |  |
| email | text | yes |  |  |
| gstin | text | yes |  |  |
| state_code | text | yes | FK | `state.code` |
| site | text | yes |  |  |
| site_address | text | yes |  |  |
| start_on | date | yes |  |  |
| end_on | date | yes |  |  |
| lines | jsonb | no |  |  |
| note | text | yes |  |  |
| reply | text | yes |  |  |
| result_booking_id | uuid | yes | FK | `rent_booking.id` |
| handled_by | uuid | yes | FK | `app_user.id` |
| handled_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## rent_setting

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| buffer_days | int4 | no |  |  |
| month_basis | text | no |  |  |
| count_return_day | bool | no |  |  |
| sunday_free | bool | no |  |  |
| late_fee_pct | numeric | no |  |  |
| hold_days | int4 | no |  |  |
| deposit_ledger_id | uuid | yes | FK | `ledger.id` |
| terms | text | yes |  |  |
| updated_at | timestamptz | no |  |  |
| page_key | text | yes |  |  |
| page_on | bool | no |  |  |
| page_intro | text | yes |  |  |

## rent_unit

Made in `700_rental.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| rent_item_id | uuid | no | FK | `rent_item.id` |
| unit_no | text | no |  |  |
| serial_no | text | yes |  |  |
| godown_id | uuid | yes | FK | `godown.id` |
| status | text | no |  |  |
| cost | numeric | yes |  |  |
| bought_on | date | yes |  |  |
| asset_ref | text | yes |  |  |
| meter | numeric | no |  |  |
| hired_from | uuid | yes | FK | `ledger.id` |
| hire_cost | numeric | yes |  |  |
| hired_until | date | yes |  |  |
| notes | text | yes |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-ecommerce-sync"></a>

# 12.1 eCommerce sync

```mermaid
erDiagram
  ecom_channel {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
    uuid bank_ledger_id FK
    uuid godown_id FK
  }
  ecom_listing {
    uuid id PK
    uuid company_id FK
    uuid channel_id FK
    uuid item_id FK
  }
  ecom_order {
    uuid id PK
    uuid company_id FK
    uuid channel_id FK
    uuid invoice_id FK
  }
  ecom_order_line {
    uuid id PK
    uuid company_id FK
    uuid order_id FK
    uuid listing_id FK
  }
  ecom_return {
    uuid id PK
    uuid company_id FK
    uuid channel_id FK
    uuid order_id FK
    uuid credit_note_id FK
  }
  ecom_settlement {
    uuid id PK
    uuid company_id FK
    uuid channel_id FK
    uuid voucher_id FK
  }
  ecom_settlement_line {
    uuid id PK
    uuid company_id FK
    uuid settlement_id FK
    uuid order_id FK
  }
  ecom_sync_log {
    uuid id PK
    uuid company_id FK
    uuid channel_id FK
  }
  ecom_tax_credit {
    uuid id PK
    uuid company_id FK
    uuid claim_voucher_id FK
  }
  ecom_listing }o--|| ecom_channel : "channel_id"
  ecom_order }o--|| ecom_channel : "channel_id"
  ecom_order_line }o--|| ecom_order : "order_id"
  ecom_order_line }o--|| ecom_listing : "listing_id"
  ecom_return }o--|| ecom_channel : "channel_id"
  ecom_return }o--|| ecom_order : "order_id"
  ecom_settlement }o--|| ecom_channel : "channel_id"
  ecom_settlement_line }o--|| ecom_settlement : "settlement_id"
  ecom_settlement_line }o--|| ecom_order : "order_id"
  ecom_sync_log }o--|| ecom_channel : "channel_id"
```

Links to tables in other areas: `company`, `godown`, `item`, `ledger`, `voucher`.

## ecom_channel

Made in `1000_ecommerce.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| name | text | no |  |  |
| mode | text | no |  |  |
| seller_id | text | yes |  |  |
| store_url | text | yes |  |  |
| secrets | jsonb | no |  |  |
| operator_gstin | text | yes |  |  |
| operator_tan | text | yes |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| bank_ledger_id | uuid | yes | FK | `ledger.id` |
| godown_id | uuid | yes | FK | `godown.id` |
| buffer_pct | numeric | no |  |  |
| buffer_qty | numeric | no |  |  |
| commission_pct | numeric | yes |  |  |
| fixed_fee | numeric | yes |  |  |
| settle_days | int4 | no |  |  |
| auto_sync | bool | no |  |  |
| auto_post | bool | no |  |  |
| active | bool | no |  |  |
| last_sync_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## ecom_listing

Made in `1000_ecommerce.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| channel_id | uuid | no | FK | `ecom_channel.id` |
| sku | text | no |  |  |
| title | text | yes |  |  |
| item_id | uuid | yes | FK | `item.id` |
| pack_qty | numeric | no |  |  |
| combo | jsonb | yes |  |  |
| price | numeric | yes |  |  |
| active | bool | no |  |  |
| pushed_qty | numeric | yes |  |  |
| pushed_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## ecom_order

Made in `1000_ecommerce.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| channel_id | uuid | no | FK | `ecom_channel.id` |
| order_no | text | no |  |  |
| order_date | date | no |  |  |
| status | text | no |  |  |
| fulfilment | text | no |  |  |
| buyer | text | yes |  |  |
| ship_state | text | yes |  |  |
| ship_city | text | yes |  |  |
| ship_pin | text | yes |  |  |
| total | numeric | no |  |  |
| taxable | numeric | no |  |  |
| tax | numeric | no |  |  |
| invoice_id | uuid | yes | FK | `voucher.id` |
| posted_at | timestamptz | yes |  |  |
| source | text | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## ecom_order_line

Made in `1000_ecommerce.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| order_id | uuid | no | FK | `ecom_order.id` |
| line_no | int4 | no |  |  |
| sku | text | no |  |  |
| listing_id | uuid | yes | FK | `ecom_listing.id` |
| qty | numeric | no |  |  |
| amount | numeric | no |  |  |
| gst_rate | numeric | yes |  |  |
| taxable | numeric | yes |  |  |
| tax | numeric | yes |  |  |
| inv_lines | jsonb | yes |  |  |

## ecom_return

Made in `1000_ecommerce.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| channel_id | uuid | no | FK | `ecom_channel.id` |
| order_id | uuid | no | FK | `ecom_order.id` |
| number | text | no |  |  |
| kind | text | no |  |  |
| date | date | no |  |  |
| status | text | no |  |  |
| reason | text | yes |  |  |
| lines | jsonb | no |  |  |
| received_on | date | yes |  |  |
| credit_note_id | uuid | yes | FK | `voucher.id` |
| claim_amount | numeric | no |  |  |
| claim_status | text | no |  |  |
| claim_ref | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## ecom_settlement

Made in `1000_ecommerce.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| channel_id | uuid | no | FK | `ecom_channel.id` |
| ref | text | no |  |  |
| date | date | no |  |  |
| period_from | date | yes |  |  |
| period_to | date | yes |  |  |
| payout | numeric | no |  |  |
| status | text | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| source | text | no |  |  |
| created_at | timestamptz | no |  |  |

## ecom_settlement_line

Made in `1000_ecommerce.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| settlement_id | uuid | no | FK | `ecom_settlement.id` |
| order_no | text | yes |  |  |
| order_id | uuid | yes | FK | `ecom_order.id` |
| kind | text | no |  |  |
| amount | numeric | no |  |  |
| gst | numeric | no |  |  |
| note | text | yes |  |  |

## ecom_sync_log

Made in `1000_ecommerce.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| channel_id | uuid | yes | FK | `ecom_channel.id` |
| at | timestamptz | no |  |  |
| what | text | no |  |  |
| ok | bool | no |  |  |
| count | int4 | no |  |  |
| message | text | yes |  |  |

## ecom_tax_credit

Made in `1000_ecommerce.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| operator | text | no |  |  |
| month | date | no |  |  |
| taxable | numeric | no |  |  |
| amount | numeric | no |  |  |
| status | text | no |  |  |
| claim_voucher_id | uuid | yes | FK | `voucher.id` |
| source | text | no |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-inventory-and-warehouse"></a>

# 13.1 Inventory and warehouse

```mermaid
erDiagram
  batch {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
  }
  item_group {
    uuid id PK
    uuid company_id FK
    uuid parent_id FK
  }
  item_kit {
    uuid kit_id PK
    uuid component_id PK
  }
  item_tax {
    uuid item_id PK
    date valid_from PK
  }
  item_unit {
    uuid item_id PK
    text uqc PK
  }
  serial {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
  }
  serial_move {
    uuid stock_move_id PK
    uuid serial_id PK
  }
  stock_doc {
    uuid id PK
    uuid company_id FK
    uuid from_godown_id FK
    uuid to_godown_id FK
    uuid created_by FK
    uuid bom_id FK
    uuid production_order_id FK
  }
  user_godown {
    uuid user_id PK
    uuid company_id PK
    uuid godown_id PK
  }
  item_group }o--|| item_group : "parent_id"
  serial_move }o--|| serial : "serial_id"
```

Links to tables in other areas: `app_user`, `bom`, `company`, `godown`, `item`, `production_order`, `stock_move`, `uqc`.

## batch

Made in `027_batches.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| item_id | uuid | no | FK | `item.id` |
| batch_no | text | no |  |  |
| mfg_date | date | yes |  |  |
| expiry_date | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## item_group

Made in `004_items.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| parent_id | uuid | yes | FK | `item_group.id` |
| name | text | no |  |  |

## item_kit

Made in `068_kits.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| kit_id | uuid | no | PK | `item.id` |
| component_id | uuid | no | PK | `item.id` |
| qty | numeric | no |  |  |

## item_tax

Made in `004_items.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| item_id | uuid | no | PK | `item.id` |
| valid_from | date | no | PK |  |
| gst_rate | numeric | no |  |  |
| cess_rate | numeric | no |  |  |

## item_unit

Made in `004_items.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| item_id | uuid | no | PK | `item.id` |
| uqc | text | no | PK | `uqc.code` |
| factor | numeric | no |  |  |
| barcode | text | yes |  |  |

## serial

Made in `028_serials.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| item_id | uuid | no | FK | `item.id` |
| serial_no | text | no |  |  |
| created_at | timestamptz | no |  |  |

## serial_move

Made in `028_serials.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| stock_move_id | uuid | no | PK | `stock_move.id` |
| serial_id | uuid | no | PK | `serial.id` |

## stock_doc

Made in `024_stock_transfer.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| number | text | no |  |  |
| date | date | no |  |  |
| from_godown_id | uuid | no | FK | `godown.id` |
| to_godown_id | uuid | yes | FK | `godown.id` |
| lines | jsonb | no |  |  |
| narration | text | yes |  |  |
| status | text | no |  |  |
| cancel_reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| purpose | text | yes |  |  |
| extra_cost | numeric | yes |  |  |
| bom_id | uuid | yes | FK | `bom.id` |
| production_order_id | uuid | yes | FK | `production_order.id` |

## user_godown

Made in `080_inventory_only.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| user_id | uuid | no | PK | `app_user.id` |
| company_id | uuid | no | PK | `company.id` |
| godown_id | uuid | no | PK | `godown.id` |

<a id="er-front-desk"></a>

# 13.2 Front desk

```mermaid
erDiagram
  gate_entry {
    uuid id PK
    uuid company_id FK
    uuid host_user_id FK
    uuid created_by FK
  }
```

Links to tables in other areas: `app_user`, `company`.

## gate_entry

Made in `083_visitors.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| pass_no | text | no |  |  |
| kind | text | no |  |  |
| name | text | no |  |  |
| phone | text | yes |  |  |
| from_company | text | yes |  |  |
| purpose | text | yes |  |  |
| host_user_id | uuid | yes | FK | `app_user.id` |
| host_name | text | yes |  |  |
| people | int4 | no |  |  |
| id_type | text | yes |  |  |
| id_last4 | text | yes |  |  |
| vehicle_no | text | yes |  |  |
| carrying | text | yes |  |  |
| doc_ref | text | yes |  |  |
| status | text | no |  |  |
| expected_on | date | yes |  |  |
| in_at | timestamptz | yes |  |  |
| out_at | timestamptz | yes |  |  |
| gate | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

<a id="er-logistics"></a>

# 13.3 Logistics

```mermaid
erDiagram
  dispatch {
    uuid id PK
    uuid company_id FK
    uuid transporter_id FK
    uuid created_by FK
  }
  dispatch_stop {
    uuid id PK
    uuid dispatch_id FK
    uuid voucher_id FK
    uuid trade_doc_id FK
    uuid party_id FK
  }
  freight_bill {
    uuid id PK
    uuid company_id FK
    uuid transporter_id FK
    uuid voucher_id FK
  }
  freight_rate {
    uuid id PK
    uuid company_id FK
    uuid transporter_id FK
  }
  item_weight {
    uuid item_id PK
    uuid company_id FK
  }
  transporter {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
  }
  dispatch }o--|| transporter : "transporter_id"
  dispatch_stop }o--|| dispatch : "dispatch_id"
  freight_bill }o--|| transporter : "transporter_id"
  freight_rate }o--|| transporter : "transporter_id"
```

Links to tables in other areas: `app_user`, `company`, `item`, `ledger`, `trade_doc`, `voucher`.

## dispatch

Made in `161_logistics.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| from_place | text | no |  |  |
| route | text | yes |  |  |
| transporter_id | uuid | yes | FK | `transporter.id` |
| vehicle_type | text | no |  |  |
| vehicle_no | text | yes |  |  |
| driver | text | yes |  |  |
| capacity_kg | numeric | yes |  |  |
| lr_no | text | yes |  |  |
| freight_expected | numeric | yes |  |  |
| status | text | no |  |  |
| dispatched_at | timestamp | yes |  |  |
| cancel_reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## dispatch_stop

Made in `161_logistics.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| dispatch_id | uuid | no | FK | `dispatch.id` |
| seq | int4 | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| trade_doc_id | uuid | yes | FK | `trade_doc.id` |
| party_id | uuid | yes | FK | `ledger.id` |
| place | text | yes |  |  |
| weight_kg | numeric | no |  |  |
| packages | int4 | yes |  |  |
| value | numeric | no |  |  |
| pod_status | text | no |  |  |
| pod_at | timestamp | yes |  |  |
| received_by | text | yes |  |  |
| pod_note | text | yes |  |  |
| short_value | numeric | no |  |  |
| pod_photo | bytea | yes |  |  |
| pod_mime | text | yes |  |  |

## freight_bill

Made in `161_logistics.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| transporter_id | uuid | no | FK | `transporter.id` |
| bill_no | text | no |  |  |
| bill_date | date | no |  |  |
| amount | numeric | no |  |  |
| dispatch_ids | uuid[] | no |  |  |
| expected | numeric | no |  |  |
| claims | numeric | no |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| decided_by | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## freight_rate

Made in `161_logistics.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| transporter_id | uuid | no | FK | `transporter.id` |
| from_place | text | no |  |  |
| to_place | text | no |  |  |
| vehicle_type | text | no |  |  |
| basis | text | no |  |  |
| rate | numeric | no |  |  |
| min_charge | numeric | no |  |  |
| valid_from | date | no |  |  |
| valid_to | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## item_weight

Made in `161_logistics.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| item_id | uuid | no | PK | `item.id` |
| company_id | uuid | no | FK | `company.id` |
| kg | numeric | no |  |  |

## transporter

Made in `161_logistics.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| trans_id | text | yes |  |  |
| contact | text | yes |  |  |
| phone | text | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-warehouse-operations"></a>

# 13.4 Warehouse operations

```mermaid
erDiagram
  bin {
    uuid id PK
    uuid company_id FK
    uuid godown_id FK
  }
  bin_move {
    int8 id PK
    uuid company_id FK
    uuid bin_id FK
    uuid item_id FK
  }
  package {
    uuid id PK
    uuid company_id FK
    uuid pick_list_id FK
  }
  pick_list {
    uuid id PK
    uuid company_id FK
    uuid godown_id FK
    uuid trade_doc_id FK
    uuid voucher_id FK
    uuid party_id FK
    uuid created_by FK
  }
  bin_move }o--|| bin : "bin_id"
  package }o--|| pick_list : "pick_list_id"
```

Links to tables in other areas: `app_user`, `company`, `godown`, `item`, `ledger`, `trade_doc`, `voucher`.

## bin

Made in `162_warehouse.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| godown_id | uuid | no | FK | `godown.id` |
| code | text | no |  |  |
| zone | text | yes |  |  |
| kind | text | no |  |  |
| capacity | numeric | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## bin_move

Made in `162_warehouse.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int8 | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| bin_id | uuid | no | FK | `bin.id` |
| item_id | uuid | no | FK | `item.id` |
| qty | numeric | no |  |  |
| kind | text | no |  |  |
| ref | text | yes |  |  |
| at | timestamp | no |  |  |
| by_user | text | yes |  |  |

## package

Made in `162_warehouse.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| pick_list_id | uuid | no | FK | `pick_list.id` |
| seq | int4 | no |  |  |
| lines | jsonb | no |  |  |
| weight_kg | numeric | yes |  |  |
| dims | text | yes |  |  |
| closed | bool | no |  |  |

## pick_list

Made in `162_warehouse.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| godown_id | uuid | no | FK | `godown.id` |
| trade_doc_id | uuid | yes | FK | `trade_doc.id` |
| voucher_id | uuid | yes | FK | `voucher.id` |
| party_id | uuid | yes | FK | `ledger.id` |
| picker | text | yes |  |  |
| status | text | no |  |  |
| lines | jsonb | no |  |  |
| picked_at | timestamp | yes |  |  |
| packed_at | timestamp | yes |  |  |
| dispatched_at | timestamp | yes |  |  |
| dispatch_ref | text | yes |  |  |
| cancel_reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

<a id="er-fleet-management"></a>

# 14.1 Fleet management

```mermaid
erDiagram
  fleet_assignment {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid driver_id FK
  }
  fleet_challan {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid driver_id FK
    uuid paid_by_ledger_id FK
    uuid voucher_id FK
  }
  fleet_defect {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid driver_id FK
    uuid job_id FK
  }
  fleet_document {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid driver_id FK
    uuid paid_by_ledger_id FK
    uuid renewed_by FK
    uuid voucher_id FK
    uuid created_by FK
  }
  fleet_driver {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid user_id FK
    uuid advance_ledger_id FK
  }
  fleet_driver_txn {
    uuid id PK
    uuid company_id FK
    uuid driver_id FK
    uuid trip_id FK
    uuid ledger_id FK
    uuid voucher_id FK
  }
  fleet_fuel {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid driver_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  fleet_incident {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid driver_id FK
  }
  fleet_inspection {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid driver_id FK
  }
  fleet_job {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid supplier_ledger_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  fleet_odometer {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
  }
  fleet_posting {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  fleet_service_plan {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
  }
  fleet_toll {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid trip_id FK
  }
  fleet_trip {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
    uuid driver_id FK
    uuid dispatch_id FK
    uuid van_day_id FK
    uuid customer_ledger_id FK
    uuid created_by FK
  }
  fleet_trip_expense {
    uuid id PK
    uuid company_id FK
    uuid trip_id FK
    uuid voucher_id FK
  }
  fleet_tyre {
    uuid id PK
    uuid company_id FK
    uuid vehicle_id FK
  }
  fleet_tyre_move {
    uuid id PK
    uuid company_id FK
    uuid tyre_id FK
    uuid vehicle_id FK
  }
  fleet_vehicle {
    uuid id PK
    uuid company_id FK
    uuid branch_id FK
    uuid cost_centre_id FK
    uuid asset_id FK
    uuid borrowing_id FK
    uuid van_godown_id FK
    uuid driver_id FK
  }
  fleet_assignment }o--|| fleet_vehicle : "vehicle_id"
  fleet_assignment }o--|| fleet_driver : "driver_id"
  fleet_challan }o--|| fleet_vehicle : "vehicle_id"
  fleet_challan }o--|| fleet_driver : "driver_id"
  fleet_defect }o--|| fleet_vehicle : "vehicle_id"
  fleet_defect }o--|| fleet_driver : "driver_id"
  fleet_defect }o--|| fleet_job : "job_id"
  fleet_document }o--|| fleet_vehicle : "vehicle_id"
  fleet_document }o--|| fleet_driver : "driver_id"
  fleet_document }o--|| fleet_document : "renewed_by"
  fleet_driver_txn }o--|| fleet_driver : "driver_id"
  fleet_driver_txn }o--|| fleet_trip : "trip_id"
  fleet_fuel }o--|| fleet_vehicle : "vehicle_id"
  fleet_fuel }o--|| fleet_driver : "driver_id"
  fleet_incident }o--|| fleet_vehicle : "vehicle_id"
  fleet_incident }o--|| fleet_driver : "driver_id"
  fleet_inspection }o--|| fleet_vehicle : "vehicle_id"
  fleet_inspection }o--|| fleet_driver : "driver_id"
  fleet_job }o--|| fleet_vehicle : "vehicle_id"
  fleet_odometer }o--|| fleet_vehicle : "vehicle_id"
  fleet_service_plan }o--|| fleet_vehicle : "vehicle_id"
  fleet_toll }o--|| fleet_vehicle : "vehicle_id"
  fleet_toll }o--|| fleet_trip : "trip_id"
  fleet_trip }o--|| fleet_vehicle : "vehicle_id"
  fleet_trip }o--|| fleet_driver : "driver_id"
  fleet_trip_expense }o--|| fleet_trip : "trip_id"
  fleet_tyre }o--|| fleet_vehicle : "vehicle_id"
  fleet_tyre_move }o--|| fleet_tyre : "tyre_id"
  fleet_tyre_move }o--|| fleet_vehicle : "vehicle_id"
  fleet_vehicle }o--|| fleet_driver : "driver_id"
```

Links to tables in other areas: `app_user`, `asset`, `borrowing`, `branch`, `company`, `cost_centre`, `dispatch`, `employee`, `godown`, `ledger`, `van_day`, `voucher`.

## fleet_assignment

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| driver_id | uuid | yes | FK | `fleet_driver.id` |
| from_date | date | no |  |  |
| to_date | date | yes |  |  |
| created_at | timestamptz | no |  |  |

## fleet_challan

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| driver_id | uuid | yes | FK | `fleet_driver.id` |
| challan_no | text | no |  |  |
| date | date | no |  |  |
| place | text | yes |  |  |
| offence | text | no |  |  |
| amount | numeric | no |  |  |
| status | text | no |  |  |
| paid_on | date | yes |  |  |
| paid_by_ledger_id | uuid | yes | FK | `ledger.id` |
| recover | bool | no |  |  |
| recovered | numeric | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |

## fleet_defect

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| driver_id | uuid | yes | FK | `fleet_driver.id` |
| reported_at | timestamp | no |  |  |
| description | text | no |  |  |
| severity | text | no |  |  |
| photo | bytea | yes |  |  |
| photo_mime | text | yes |  |  |
| status | text | no |  |  |
| job_id | uuid | yes | FK | `fleet_job.id` |
| created_at | timestamptz | no |  |  |

## fleet_document

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vehicle_id | uuid | yes | FK | `fleet_vehicle.id` |
| driver_id | uuid | yes | FK | `fleet_driver.id` |
| kind | text | no |  |  |
| number | text | yes |  |  |
| issuer | text | yes |  |  |
| valid_from | date | yes |  |  |
| valid_to | date | yes |  |  |
| cost | numeric | no |  |  |
| paid_by_ledger_id | uuid | yes | FK | `ledger.id` |
| renewed_by | uuid | yes | FK | `fleet_document.id` |
| file | bytea | yes |  |  |
| file_mime | text | yes |  |  |
| file_name | text | yes |  |  |
| note | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## fleet_driver

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| employee_id | uuid | yes | FK | `employee.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| phone | text | yes |  |  |
| licence_no | text | yes |  |  |
| licence_class | text | yes |  |  |
| licence_expiry | date | yes |  |  |
| hazardous | bool | no |  |  |
| badge_no | text | yes |  |  |
| medical_expiry | date | yes |  |  |
| joined_on | date | yes |  |  |
| advance_ledger_id | uuid | yes | FK | `ledger.id` |
| active | bool | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## fleet_driver_txn

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| driver_id | uuid | no | FK | `fleet_driver.id` |
| date | date | no |  |  |
| kind | text | no |  |  |
| amount | numeric | no |  |  |
| trip_id | uuid | yes | FK | `fleet_trip.id` |
| ledger_id | uuid | yes | FK | `ledger.id` |
| note | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |

## fleet_fuel

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| driver_id | uuid | yes | FK | `fleet_driver.id` |
| date | date | no |  |  |
| odometer | numeric | no |  |  |
| litres | numeric | no |  |  |
| rate | numeric | no |  |  |
| amount | numeric | no |  |  |
| full_tank | bool | no |  |  |
| station | text | yes |  |  |
| pay_mode | text | no |  |  |
| bill_no | text | yes |  |  |
| photo | bytea | yes |  |  |
| photo_mime | text | yes |  |  |
| source | text | no |  |  |
| flags | text[] | no |  |  |
| trip_id | uuid | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## fleet_incident

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| driver_id | uuid | yes | FK | `fleet_driver.id` |
| date | date | no |  |  |
| kind | text | no |  |  |
| place | text | yes |  |  |
| description | text | no |  |  |
| third_party | bool | no |  |  |
| fir_no | text | yes |  |  |
| insurer | text | yes |  |  |
| claim_no | text | yes |  |  |
| surveyor | text | yes |  |  |
| estimate | numeric | no |  |  |
| claimed | numeric | no |  |  |
| approved | numeric | no |  |  |
| received | numeric | no |  |  |
| received_on | date | yes |  |  |
| status | text | no |  |  |
| job_id | uuid | yes |  |  |
| created_at | timestamptz | no |  |  |

## fleet_inspection

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| driver_id | uuid | yes | FK | `fleet_driver.id` |
| at | timestamp | no |  |  |
| odometer | numeric | yes |  |  |
| items | jsonb | no |  |  |
| all_ok | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## fleet_job

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| kind | text | no |  |  |
| opened_on | date | no |  |  |
| closed_on | date | yes |  |  |
| odometer | numeric | yes |  |  |
| workshop | text | yes |  |  |
| supplier_ledger_id | uuid | yes | FK | `ledger.id` |
| bill_no | text | yes |  |  |
| complaint | text | no |  |  |
| work_done | text | yes |  |  |
| plan_ids | uuid[] | no |  |  |
| parts | jsonb | no |  |  |
| stock_doc_ids | uuid[] | no |  |  |
| parts_cost | numeric | no |  |  |
| labour_cost | numeric | no |  |  |
| outside_cost | numeric | no |  |  |
| gst | numeric | no |  |  |
| status | text | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## fleet_odometer

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| on_date | date | no |  |  |
| reading | numeric | no |  |  |
| source | text | no |  |  |
| ref_id | uuid | yes |  |  |
| created_at | timestamptz | no |  |  |

## fleet_posting

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| date | date | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| amount | numeric | no |  |  |
| items | jsonb | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## fleet_service_plan

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| name | text | no |  |  |
| every_km | numeric | yes |  |  |
| every_days | int4 | yes |  |  |
| last_km | numeric | yes |  |  |
| last_on | date | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## fleet_toll

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| vehicle_id | uuid | yes | FK | `fleet_vehicle.id` |
| reg_no | text | no |  |  |
| at | timestamp | no |  |  |
| plaza | text | yes |  |  |
| amount | numeric | no |  |  |
| txn_id | text | no |  |  |
| trip_id | uuid | yes | FK | `fleet_trip.id` |
| created_at | timestamptz | no |  |  |

## fleet_trip

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| vehicle_id | uuid | no | FK | `fleet_vehicle.id` |
| driver_id | uuid | yes | FK | `fleet_driver.id` |
| start_on | date | no |  |  |
| end_on | date | yes |  |  |
| start_odo | numeric | no |  |  |
| end_odo | numeric | yes |  |  |
| from_place | text | no |  |  |
| to_place | text | yes |  |  |
| purpose | text | yes |  |  |
| kind | text | no |  |  |
| dispatch_id | uuid | yes | FK | `dispatch.id` |
| van_day_id | uuid | yes | FK | `van_day.id` |
| customer_ledger_id | uuid | yes | FK | `ledger.id` |
| freight | numeric | no |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## fleet_trip_expense

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| trip_id | uuid | no | FK | `fleet_trip.id` |
| head | text | no |  |  |
| amount | numeric | no |  |  |
| paid_by | text | no |  |  |
| note | text | yes |  |  |
| toll_id | uuid | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_at | timestamptz | no |  |  |

## fleet_tyre

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| serial_no | text | no |  |  |
| make | text | yes |  |  |
| size | text | yes |  |  |
| cost | numeric | no |  |  |
| bought_on | date | yes |  |  |
| status | text | no |  |  |
| vehicle_id | uuid | yes | FK | `fleet_vehicle.id` |
| position | text | yes |  |  |
| fitted_odo | numeric | yes |  |  |
| km_run | numeric | no |  |  |
| retreads | int4 | no |  |  |
| retread_cost | numeric | no |  |  |
| scrapped_on | date | yes |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## fleet_tyre_move

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| tyre_id | uuid | no | FK | `fleet_tyre.id` |
| date | date | no |  |  |
| action | text | no |  |  |
| vehicle_id | uuid | yes | FK | `fleet_vehicle.id` |
| position | text | yes |  |  |
| odometer | numeric | yes |  |  |
| km | numeric | no |  |  |
| cost | numeric | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## fleet_vehicle

Made in `650_fleet.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| reg_no | text | no |  |  |
| kind | text | no |  |  |
| make | text | yes |  |  |
| model | text | yes |  |  |
| year | int4 | yes |  |  |
| fuel | text | no |  |  |
| seats | int4 | yes |  |  |
| tank_litres | numeric | yes |  |  |
| expected_kmpl | numeric | yes |  |  |
| capacity_kg | numeric | yes |  |  |
| ownership | text | no |  |  |
| owner_name | text | yes |  |  |
| chassis_no | text | yes |  |  |
| engine_no | text | yes |  |  |
| branch_id | uuid | yes | FK | `branch.id` |
| cost_centre_id | uuid | yes | FK | `cost_centre.id` |
| asset_id | uuid | yes | FK | `asset.id` |
| borrowing_id | uuid | yes | FK | `borrowing.id` |
| van_godown_id | uuid | yes | FK | `godown.id` |
| driver_id | uuid | yes | FK | `fleet_driver.id` |
| odometer | numeric | no |  |  |
| odometer_on | date | yes |  |  |
| status | text | no |  |  |
| sold_on | date | yes |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-esg-and-brsr"></a>

# 15.1 ESG and BRSR

```mermaid
erDiagram
  esg_activity {
    uuid id PK
    uuid company_id FK
    uuid site_id FK
    uuid factor_id FK
    uuid approved_by FK
    uuid created_by FK
  }
  esg_answer {
    uuid company_id PK
    text fy PK
    text qid PK
    uuid updated_by FK
  }
  esg_factor {
    uuid id PK
    uuid company_id FK
  }
  esg_gov {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  esg_item_map {
    uuid company_id PK
    uuid item_id PK
    uuid factor_id FK
  }
  esg_lock {
    uuid company_id PK
    text fy PK
    uuid locked_by FK
  }
  esg_partner {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
  }
  esg_policy {
    uuid company_id PK
    int4 principle PK
  }
  esg_safety {
    uuid id PK
    uuid company_id FK
    uuid site_id FK
    uuid employee_id FK
    uuid created_by FK
  }
  esg_settings {
    uuid company_id PK
  }
  esg_site {
    uuid id PK
    uuid company_id FK
    uuid branch_id FK
  }
  esg_spend_map {
    uuid company_id PK
    uuid ledger_id PK
    uuid factor_id FK
  }
  esg_target {
    uuid id PK
    uuid company_id FK
  }
  esg_waste {
    uuid id PK
    uuid company_id FK
    uuid site_id FK
    uuid created_by FK
  }
  esg_water {
    uuid id PK
    uuid company_id FK
    uuid site_id FK
    uuid created_by FK
  }
  esg_activity }o--|| esg_site : "site_id"
  esg_activity }o--|| esg_factor : "factor_id"
  esg_item_map }o--|| esg_factor : "factor_id"
  esg_safety }o--|| esg_site : "site_id"
  esg_spend_map }o--|| esg_factor : "factor_id"
  esg_waste }o--|| esg_site : "site_id"
  esg_water }o--|| esg_site : "site_id"
```

Links to tables in other areas: `app_user`, `branch`, `company`, `employee`, `item`, `ledger`.

## esg_activity

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| site_id | uuid | yes | FK | `esg_site.id` |
| period | text | no |  |  |
| factor_id | uuid | no | FK | `esg_factor.id` |
| quantity | numeric | no |  |  |
| kg | numeric | no |  |  |
| gj | numeric | no |  |  |
| amount | numeric | yes |  |  |
| source | text | no |  |  |
| ref_id | uuid | yes |  |  |
| note | text | yes |  |  |
| evidence | bytea | yes |  |  |
| evidence_mime | text | yes |  |  |
| evidence_name | text | yes |  |  |
| status | text | no |  |  |
| approved_by | uuid | yes | FK | `app_user.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## esg_answer

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| fy | text | no | PK |  |
| qid | text | no | PK |  |
| value | text | no |  |  |
| updated_by | uuid | yes | FK | `app_user.id` |
| updated_at | timestamptz | no |  |  |

## esg_factor

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| category | text | no |  |  |
| scope | int4 | no |  |  |
| unit | text | no |  |  |
| kg_per_unit | numeric | no |  |  |
| gj_per_unit | numeric | yes |  |  |
| renewable | bool | no |  |  |
| source | text | yes |  |  |
| year | text | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## esg_gov

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| stakeholder | text | yes |  |  |
| date | date | no |  |  |
| title | text | no |  |  |
| amount | numeric | yes |  |  |
| authority | text | yes |  |  |
| status | text | no |  |  |
| resolved_on | date | yes |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## esg_item_map

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| item_id | uuid | no | PK | `item.id` |
| factor_id | uuid | no | FK | `esg_factor.id` |
| per_unit | numeric | no |  |  |

## esg_lock

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| fy | text | no | PK |  |
| locked_by | uuid | yes | FK | `app_user.id` |
| locked_at | timestamptz | no |  |  |

## esg_partner

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| ledger_id | uuid | no | FK | `ledger.id` |
| fy | text | no |  |  |
| side | text | no |  |  |
| answers | jsonb | no |  |  |
| score | int4 | yes |  |  |
| assessed_on | date | yes |  |  |
| note | text | yes |  |  |

## esg_policy

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| principle | int4 | no | PK |  |
| has_policy | bool | no |  |  |
| board_ok | bool | no |  |  |
| web_link | text | yes |  |  |
| value_chain | bool | no |  |  |
| standard | text | yes |  |  |
| owner | text | yes |  |  |
| note | text | yes |  |  |

## esg_safety

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| site_id | uuid | yes | FK | `esg_site.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| person | text | no |  |  |
| kind | text | no |  |  |
| days_lost | numeric | no |  |  |
| employee_id | uuid | yes | FK | `employee.id` |
| what | text | no |  |  |
| action | text | yes |  |  |
| status | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## esg_settings

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| data | jsonb | no |  |  |
| updated_at | timestamptz | no |  |  |

## esg_site

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| kind | text | no |  |  |
| branch_id | uuid | yes | FK | `branch.id` |
| state_code | bpchar | yes |  |  |
| address | text | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## esg_spend_map

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| ledger_id | uuid | no | PK | `ledger.id` |
| category | text | no |  |  |
| factor_id | uuid | yes | FK | `esg_factor.id` |

## esg_target

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| metric | text | no |  |  |
| base_fy | text | no |  |  |
| target_fy | text | no |  |  |
| target_value | numeric | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## esg_waste

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| site_id | uuid | yes | FK | `esg_site.id` |
| period | text | no |  |  |
| category | text | no |  |  |
| route | text | no |  |  |
| tonnes | numeric | no |  |  |
| handler | text | yes |  |  |
| note | text | yes |  |  |
| status | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## esg_water

Made in `1050_esg.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| site_id | uuid | yes | FK | `esg_site.id` |
| period | text | no |  |  |
| kind | text | no |  |  |
| source | text | no |  |  |
| treatment | text | no |  |  |
| kl | numeric | no |  |  |
| stressed | bool | no |  |  |
| note | text | yes |  |  |
| status | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

<a id="er-manufacturing"></a>

# 16.1 Manufacturing

```mermaid
erDiagram
  bom {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
    uuid created_by FK
  }
  bom_line {
    uuid bom_id PK
    int4 line_no PK
    uuid item_id FK
  }
  jobwork_doc {
    uuid id PK
    uuid company_id FK
    uuid party_ledger_id FK
    uuid challan_id FK
    uuid stock_doc_id FK
    uuid waste_doc_id FK
    uuid created_by FK
  }
  production_order {
    uuid id PK
    uuid company_id FK
    uuid bom_id FK
    uuid item_id FK
    uuid created_by FK
  }
  qc_inspection {
    uuid id PK
    uuid company_id FK
    uuid party_ledger_id FK
    uuid item_id FK
    uuid godown_id FK
    uuid transfer_id FK
    uuid created_by FK
  }
  qc_plan {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
  }
  bom_line }o--|| bom : "bom_id"
  jobwork_doc }o--|| jobwork_doc : "challan_id"
  production_order }o--|| bom : "bom_id"
```

Links to tables in other areas: `app_user`, `company`, `godown`, `item`, `ledger`, `stock_doc`.

## bom

Made in `036_manufacturing.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| item_id | uuid | no | FK | `item.id` |
| name | text | no |  |  |
| output_qty | numeric | no |  |  |
| is_default | bool | no |  |  |
| is_active | bool | no |  |  |
| notes | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## bom_line

Made in `036_manufacturing.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| bom_id | uuid | no | PK | `bom.id` |
| line_no | int4 | no | PK |  |
| kind | text | no |  |  |
| item_id | uuid | no | FK | `item.id` |
| qty | numeric | no |  |  |
| wastage_pct | numeric | no |  |  |
| rate | numeric | yes |  |  |

## jobwork_doc

Made in `076_jobwork.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| direction | text | no |  |  |
| kind | text | no |  |  |
| number | text | no |  |  |
| date | date | no |  |  |
| party_ledger_id | uuid | no | FK | `ledger.id` |
| challan_id | uuid | yes | FK | `jobwork_doc.id` |
| their_no | text | yes |  |  |
| their_date | date | yes |  |  |
| nature | text | yes |  |  |
| lines | jsonb | no |  |  |
| made | jsonb | no |  |  |
| stock_doc_id | uuid | yes | FK | `stock_doc.id` |
| waste_doc_id | uuid | yes | FK | `stock_doc.id` |
| status | text | no |  |  |
| cancel_reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## production_order

Made in `036_manufacturing.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| due_date | date | yes |  |  |
| bom_id | uuid | no | FK | `bom.id` |
| item_id | uuid | no | FK | `item.id` |
| qty | numeric | no |  |  |
| status | text | no |  |  |
| narration | text | yes |  |  |
| close_reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## qc_inspection

Made in `075_quality.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| stage | text | no |  |  |
| source_kind | text | no |  |  |
| source_id | uuid | no |  |  |
| source_no | text | yes |  |  |
| party_ledger_id | uuid | yes | FK | `ledger.id` |
| item_id | uuid | no | FK | `item.id` |
| godown_id | uuid | yes | FK | `godown.id` |
| qty_received | numeric | no |  |  |
| qty_inspected | numeric | no |  |  |
| qty_rejected | numeric | no |  |  |
| results | jsonb | no |  |  |
| verdict | text | no |  |  |
| outcome | text | no |  |  |
| reason | text | yes |  |  |
| transfer_id | uuid | yes | FK | `stock_doc.id` |
| status | text | no |  |  |
| cancel_reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## qc_plan

Made in `075_quality.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| item_id | uuid | no | FK | `item.id` |
| on_receipt | bool | no |  |  |
| on_production | bool | no |  |  |
| sample_pct | numeric | yes |  |  |
| parameters | jsonb | no |  |  |
| notes | text | yes |  |  |

<a id="er-plant-maintenance"></a>

# 16.2 Plant maintenance

```mermaid
erDiagram
  machine {
    uuid id PK
    uuid company_id FK
    uuid asset_id FK
  }
  machine_reading {
    uuid id PK
    uuid company_id FK
    uuid machine_id FK
  }
  maint_job {
    uuid id PK
    uuid company_id FK
    uuid machine_id FK
    uuid plan_id FK
  }
  pm_plan {
    uuid id PK
    uuid company_id FK
    uuid machine_id FK
  }
  machine_reading }o--|| machine : "machine_id"
  maint_job }o--|| machine : "machine_id"
  maint_job }o--|| pm_plan : "plan_id"
  pm_plan }o--|| machine : "machine_id"
```

Links to tables in other areas: `asset`, `company`.

## machine

Made in `156_maintenance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| asset_id | uuid | yes | FK | `asset.id` |
| category | text | yes |  |  |
| make | text | yes |  |  |
| model | text | yes |  |  |
| serial_no | text | yes |  |  |
| location | text | yes |  |  |
| installed_on | date | yes |  |  |
| warranty_until | date | yes |  |  |
| criticality | text | no |  |  |
| hours_per_day | numeric | no |  |  |
| meter | numeric | no |  |  |
| meter_on | date | yes |  |  |
| specs | jsonb | no |  |  |
| status | text | no |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## machine_reading

Made in `156_maintenance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| machine_id | uuid | no | FK | `machine.id` |
| on_date | date | no |  |  |
| reading | numeric | no |  |  |

## maint_job

Made in `156_maintenance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| machine_id | uuid | no | FK | `machine.id` |
| plan_id | uuid | yes | FK | `pm_plan.id` |
| kind | text | no |  |  |
| reported_at | timestamp | no |  |  |
| problem | text | yes |  |  |
| cause | text | yes |  |  |
| action | text | yes |  |  |
| technician | text | yes |  |  |
| started_at | timestamp | yes |  |  |
| finished_at | timestamp | yes |  |  |
| status | text | no |  |  |
| checklist | jsonb | no |  |  |
| spares | jsonb | no |  |  |
| stock_doc_ids | uuid[] | no |  |  |
| spares_cost | numeric | no |  |  |
| labour_cost | numeric | no |  |  |
| outside_cost | numeric | no |  |  |
| meter_at | numeric | yes |  |  |
| created_at | timestamptz | no |  |  |

## pm_plan

Made in `156_maintenance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| machine_id | uuid | no | FK | `machine.id` |
| title | text | no |  |  |
| every_days | int4 | yes |  |  |
| every_hours | numeric | yes |  |  |
| checklist | jsonb | no |  |  |
| last_done_on | date | yes |  |  |
| last_done_hours | numeric | yes |  |  |
| active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

<a id="er-shop-floor"></a>

# 16.3 Shop floor

```mermaid
erDiagram
  floor_entry {
    uuid id PK
    uuid company_id FK
    uuid shift_id FK
    uuid machine_id FK
    uuid item_id FK
    uuid production_order_id FK
    uuid stock_doc_id FK
    uuid created_by FK
  }
  machine_rate {
    uuid id PK
    uuid company_id FK
    uuid machine_id FK
    uuid item_id FK
  }
```

Links to tables in other areas: `app_user`, `company`, `item`, `machine`, `production_order`, `shift`, `stock_doc`.

## floor_entry

Made in `165_shopfloor.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| date | date | no |  |  |
| shift_id | uuid | yes | FK | `shift.id` |
| machine_id | uuid | no | FK | `machine.id` |
| item_id | uuid | no | FK | `item.id` |
| production_order_id | uuid | yes | FK | `production_order.id` |
| operator | text | yes |  |  |
| planned_min | int4 | no |  |  |
| downtime | jsonb | no |  |  |
| down_min | int4 | no |  |  |
| ideal_per_hour | numeric | no |  |  |
| good_qty | numeric | no |  |  |
| reject_qty | numeric | no |  |  |
| rejects | jsonb | no |  |  |
| stock_doc_id | uuid | yes | FK | `stock_doc.id` |
| status | text | no |  |  |
| cancel_reason | text | yes |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## machine_rate

Made in `165_shopfloor.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| machine_id | uuid | no | FK | `machine.id` |
| item_id | uuid | no | FK | `item.id` |
| ideal_per_hour | numeric | no |  |  |

<a id="er-product-lifecycle"></a>

# 16.4 Product lifecycle

```mermaid
erDiagram
  plm_bom {
    uuid id PK
    uuid company_id FK
    uuid part_id FK
    uuid mfg_bom_id FK
    uuid created_by FK
  }
  plm_bom_line {
    uuid bom_id PK
    int4 line_no PK
    uuid part_id FK
  }
  plm_doc {
    uuid id PK
    uuid company_id FK
    uuid part_id FK
    uuid checked_out_by FK
    uuid created_by FK
  }
  plm_doc_file {
    uuid doc_id PK
    int4 version PK
    uuid by_user FK
  }
  plm_eco {
    uuid id PK
    uuid company_id FK
    uuid part_id FK
    uuid doc_id FK
    uuid ecr_id FK
    uuid old_bom_id FK
    uuid new_bom_id FK
    uuid stage_id FK
    uuid owner_id FK
    uuid applied_by FK
    uuid created_by FK
  }
  plm_eco_event {
    uuid id PK
    uuid eco_id FK
    uuid stage_id FK
    uuid user_id FK
  }
  plm_ecr {
    uuid id PK
    uuid company_id FK
    uuid part_id FK
    uuid raised_by FK
  }
  plm_part {
    uuid id PK
    uuid company_id FK
    uuid item_id FK
    uuid owner_id FK
    uuid created_by FK
  }
  plm_part_mfr {
    uuid part_id PK
    int4 line_no PK
    uuid supplier_id FK
  }
  plm_part_rev {
    uuid id PK
    uuid part_id FK
    uuid by_user FK
  }
  plm_stage {
    uuid id PK
    uuid company_id FK
  }
  plm_bom }o--|| plm_part : "part_id"
  plm_bom_line }o--|| plm_bom : "bom_id"
  plm_bom_line }o--|| plm_part : "part_id"
  plm_doc }o--|| plm_part : "part_id"
  plm_doc_file }o--|| plm_doc : "doc_id"
  plm_eco }o--|| plm_part : "part_id"
  plm_eco }o--|| plm_doc : "doc_id"
  plm_eco }o--|| plm_ecr : "ecr_id"
  plm_eco }o--|| plm_bom : "old_bom_id"
  plm_eco }o--|| plm_bom : "new_bom_id"
  plm_eco }o--|| plm_stage : "stage_id"
  plm_eco_event }o--|| plm_eco : "eco_id"
  plm_eco_event }o--|| plm_stage : "stage_id"
  plm_ecr }o--|| plm_part : "part_id"
  plm_part_mfr }o--|| plm_part : "part_id"
  plm_part_rev }o--|| plm_part : "part_id"
```

Links to tables in other areas: `app_user`, `bom`, `company`, `item`, `ledger`.

## plm_bom

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| part_id | uuid | no | FK | `plm_part.id` |
| rev | text | no |  |  |
| status | text | no |  |  |
| output_qty | numeric | no |  |  |
| eco_id | uuid | yes |  |  |
| released_on | date | yes |  |  |
| mfg_bom_id | uuid | yes | FK | `bom.id` |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## plm_bom_line

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| bom_id | uuid | no | PK | `plm_bom.id` |
| line_no | int4 | no | PK |  |
| part_id | uuid | no | FK | `plm_part.id` |
| qty | numeric | no |  |  |
| wastage_pct | numeric | no |  |  |
| ref_des | text | yes |  |  |
| note | text | yes |  |  |

## plm_doc

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| title | text | no |  |  |
| kind | text | no |  |  |
| rev | text | no |  |  |
| status | text | no |  |  |
| part_id | uuid | yes | FK | `plm_part.id` |
| checked_out_by | uuid | yes | FK | `app_user.id` |
| checked_out_at | timestamptz | yes |  |  |
| eco_id | uuid | yes |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## plm_doc_file

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| doc_id | uuid | no | PK | `plm_doc.id` |
| version | int4 | no | PK |  |
| rev | text | no |  |  |
| file_name | text | no |  |  |
| mime | text | no |  |  |
| size | int4 | no |  |  |
| data | bytea | no |  |  |
| note | text | yes |  |  |
| by_user | uuid | yes | FK | `app_user.id` |
| at | timestamptz | no |  |  |

## plm_eco

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| title | text | no |  |  |
| kind | text | no |  |  |
| reason | text | yes |  |  |
| priority | text | no |  |  |
| part_id | uuid | yes | FK | `plm_part.id` |
| doc_id | uuid | yes | FK | `plm_doc.id` |
| ecr_id | uuid | yes | FK | `plm_ecr.id` |
| old_bom_id | uuid | yes | FK | `plm_bom.id` |
| new_bom_id | uuid | yes | FK | `plm_bom.id` |
| old_rev | text | yes |  |  |
| new_rev | text | yes |  |  |
| to_state | text | yes |  |  |
| stage_id | uuid | yes | FK | `plm_stage.id` |
| status | text | no |  |  |
| effective_on | date | yes |  |  |
| disposition | text | no |  |  |
| move_orders | bool | no |  |  |
| update_cost | bool | no |  |  |
| annual_qty | numeric | yes |  |  |
| owner_id | uuid | yes | FK | `app_user.id` |
| due_on | date | yes |  |  |
| applied_on | date | yes |  |  |
| applied_by | uuid | yes | FK | `app_user.id` |
| result | jsonb | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## plm_eco_event

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| eco_id | uuid | no | FK | `plm_eco.id` |
| stage_id | uuid | yes | FK | `plm_stage.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| action | text | no |  |  |
| comment | text | yes |  |  |
| at | timestamptz | no |  |  |

## plm_ecr

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| title | text | no |  |  |
| problem | text | yes |  |  |
| kind | text | no |  |  |
| priority | text | no |  |  |
| part_id | uuid | yes | FK | `plm_part.id` |
| source_ref | text | yes |  |  |
| status | text | no |  |  |
| decision | text | yes |  |  |
| eco_id | uuid | yes |  |  |
| raised_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## plm_part

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| name | text | no |  |  |
| description | text | yes |  |  |
| category | text | yes |  |  |
| uom | text | no |  |  |
| make_buy | text | no |  |  |
| lifecycle | text | no |  |  |
| revision | text | no |  |  |
| item_id | uuid | yes | FK | `item.id` |
| owner_id | uuid | yes | FK | `app_user.id` |
| lead_days | int4 | yes |  |  |
| unit_cost | numeric | yes |  |  |
| tags | text[] | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## plm_part_mfr

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| part_id | uuid | no | PK | `plm_part.id` |
| line_no | int4 | no | PK |  |
| maker | text | no |  |  |
| maker_part | text | yes |  |  |
| supplier_id | uuid | yes | FK | `ledger.id` |
| status | text | no |  |  |
| preferred | bool | no |  |  |

## plm_part_rev

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| part_id | uuid | no | FK | `plm_part.id` |
| rev | text | no |  |  |
| lifecycle | text | no |  |  |
| eco_id | uuid | yes |  |  |
| on_date | date | no |  |  |
| note | text | yes |  |  |
| by_user | uuid | yes | FK | `app_user.id` |
| at | timestamptz | no |  |  |

## plm_stage

Made in `1100_plm.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| eco_kind | text | no |  |  |
| seq | int4 | no |  |  |
| name | text | no |  |  |
| rule | text | no |  |  |
| approvers | uuid[] | no |  |  |

<a id="er-payroll-and-hr"></a>

# 17.1 Payroll and HR

```mermaid
erDiagram
  appraisal {
    uuid id PK
    uuid company_id FK
    uuid cycle_id FK
    uuid employee_id FK
    uuid structure_id FK
  }
  appraisal_cycle {
    uuid id PK
    uuid company_id FK
  }
  att_request {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid decided_by FK
  }
  attendance {
    uuid company_id FK
    uuid employee_id PK
    date date PK
    uuid marked_by FK
  }
  candidate {
    uuid id PK
    uuid company_id FK
    uuid opening_id FK
    uuid employee_id FK
  }
  emp_asset {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
  }
  employee {
    uuid id PK
    uuid company_id FK
    uuid branch_id FK
    uuid manager_id FK
    uuid user_id FK
    bpchar pt_state FK
    uuid cost_centre_id FK
    uuid shift_id FK
    uuid grade_id FK
  }
  employee_loan {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  employee_skill {
    uuid employee_id PK
    uuid skill_id PK
  }
  exit_case {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid decided_by FK
  }
  exit_clearance {
    uuid id PK
    uuid exit_id FK
    uuid asset_id FK
    uuid by_user FK
  }
  exit_settlement {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid voucher_id FK
    uuid pay_voucher_id FK
    uuid created_by FK
  }
  expense_claim {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid decided_by FK
    uuid voucher_id FK
    uuid pay_voucher_id FK
    uuid pay_run_id FK
    uuid created_by FK
    uuid trip_id FK
    uuid adjust_voucher_id FK
  }
  expense_claim_line {
    uuid id PK
    uuid claim_id FK
    uuid ledger_id FK
  }
  expense_receipt {
    uuid id PK
    uuid claim_id FK
  }
  holiday {
    uuid company_id PK
    date date PK
  }
  hr_letter {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid template_id FK
    uuid issued_by FK
  }
  hr_letter_template {
    uuid id PK
    uuid company_id FK
  }
  job_opening {
    uuid id PK
    uuid company_id FK
  }
  leave_opening {
    uuid employee_id PK
    uuid leave_type_id PK
    date year_start PK
  }
  leave_request {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid leave_type_id FK
    uuid decided_by FK
    uuid created_by FK
  }
  leave_type {
    uuid id PK
    uuid company_id FK
  }
  onboarding_task {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
  }
  org_department {
    uuid id PK
    uuid company_id FK
    uuid parent_id FK
    uuid head_id FK
    uuid cost_centre_id FK
  }
  org_designation {
    uuid id PK
    uuid company_id FK
    uuid grade_id FK
  }
  org_grade {
    uuid id PK
    uuid company_id FK
  }
  org_position {
    uuid id PK
    uuid company_id FK
    uuid department_id FK
    uuid designation_id FK
  }
  payroll_run {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid pay_voucher_id FK
    uuid created_by FK
  }
  payslip {
    uuid id PK
    uuid run_id FK
    uuid company_id FK
    uuid employee_id FK
  }
  punch {
    uuid company_id FK
    uuid employee_id PK
    timestamp at PK
    uuid import_id FK
  }
  punch_import {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  roster {
    uuid company_id FK
    uuid employee_id PK
    date date PK
    uuid shift_id FK
  }
  salary_component {
    uuid id PK
    uuid company_id FK
    uuid ledger_id FK
  }
  salary_structure {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid created_by FK
  }
  shift {
    uuid id PK
    uuid company_id FK
  }
  skill {
    uuid id PK
    uuid company_id FK
  }
  statutory_payment {
    uuid id PK
    uuid company_id FK
    uuid voucher_id FK
    uuid created_by FK
  }
  tax_declaration {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid updated_by FK
  }
  training {
    uuid id PK
    uuid company_id FK
    uuid skill_id FK
  }
  training_seat {
    uuid training_id PK
    uuid employee_id PK
  }
  travel_policy {
    uuid id PK
    uuid company_id FK
  }
  trip {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid advance_voucher_id FK
    uuid decided_by FK
    uuid created_by FK
  }
  appraisal }o--|| appraisal_cycle : "cycle_id"
  appraisal }o--|| employee : "employee_id"
  appraisal }o--|| salary_structure : "structure_id"
  att_request }o--|| employee : "employee_id"
  attendance }o--|| employee : "employee_id"
  candidate }o--|| job_opening : "opening_id"
  candidate }o--|| employee : "employee_id"
  emp_asset }o--|| employee : "employee_id"
  employee }o--|| employee : "manager_id"
  employee }o--|| shift : "shift_id"
  employee }o--|| org_grade : "grade_id"
  employee_loan }o--|| employee : "employee_id"
  employee_skill }o--|| employee : "employee_id"
  employee_skill }o--|| skill : "skill_id"
  exit_case }o--|| employee : "employee_id"
  exit_clearance }o--|| exit_case : "exit_id"
  exit_clearance }o--|| emp_asset : "asset_id"
  exit_settlement }o--|| employee : "employee_id"
  expense_claim }o--|| employee : "employee_id"
  expense_claim }o--|| payroll_run : "pay_run_id"
  expense_claim }o--|| trip : "trip_id"
  expense_claim_line }o--|| expense_claim : "claim_id"
  expense_receipt }o--|| expense_claim : "claim_id"
  hr_letter }o--|| employee : "employee_id"
  hr_letter }o--|| hr_letter_template : "template_id"
  leave_opening }o--|| employee : "employee_id"
  leave_opening }o--|| leave_type : "leave_type_id"
  leave_request }o--|| employee : "employee_id"
  leave_request }o--|| leave_type : "leave_type_id"
  onboarding_task }o--|| employee : "employee_id"
  org_department }o--|| org_department : "parent_id"
  org_department }o--|| employee : "head_id"
  org_designation }o--|| org_grade : "grade_id"
  org_position }o--|| org_department : "department_id"
  org_position }o--|| org_designation : "designation_id"
  payslip }o--|| payroll_run : "run_id"
  payslip }o--|| employee : "employee_id"
  punch }o--|| employee : "employee_id"
  punch }o--|| punch_import : "import_id"
  roster }o--|| employee : "employee_id"
  roster }o--|| shift : "shift_id"
  salary_structure }o--|| employee : "employee_id"
  tax_declaration }o--|| employee : "employee_id"
  training }o--|| skill : "skill_id"
  training_seat }o--|| training : "training_id"
  training_seat }o--|| employee : "employee_id"
  trip }o--|| employee : "employee_id"
```

Links to tables in other areas: `app_user`, `branch`, `company`, `cost_centre`, `ledger`, `state`, `voucher`.

## appraisal

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| cycle_id | uuid | no | FK | `appraisal_cycle.id` |
| employee_id | uuid | no | FK | `employee.id` |
| goals | jsonb | no |  |  |
| self_note | text | yes |  |  |
| manager_note | text | yes |  |  |
| rating | numeric | yes |  |  |
| increment_pct | numeric | yes |  |  |
| increment_from | date | yes |  |  |
| status | text | no |  |  |
| structure_id | uuid | yes | FK | `salary_structure.id` |

## appraisal_cycle

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| period_from | date | no |  |  |
| period_to | date | no |  |  |
| status | text | no |  |  |
| created_at | timestamptz | no |  |  |

## att_request

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| date | date | no |  |  |
| kind | text | no |  |  |
| in_time | time | yes |  |  |
| out_time | time | yes |  |  |
| reason | text | no |  |  |
| status | text | no |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## attendance

Made in `088_hr.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | PK | `employee.id` |
| date | date | no | PK |  |
| status | text | no |  |  |
| in_time | time | yes |  |  |
| out_time | time | yes |  |  |
| ot_hours | numeric | no |  |  |
| note | text | yes |  |  |
| marked_by | uuid | yes | FK | `app_user.id` |
| source | text | yes |  |  |
| late_min | int4 | yes |  |  |
| worked_min | int4 | yes |  |  |

## candidate

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| opening_id | uuid | yes | FK | `job_opening.id` |
| name | text | no |  |  |
| phone | text | yes |  |  |
| email | text | yes |  |  |
| source | text | yes |  |  |
| stage | text | no |  |  |
| expected_ctc | numeric | yes |  |  |
| offered_ctc | numeric | yes |  |  |
| joining_date | date | yes |  |  |
| notes | jsonb | no |  |  |
| employee_id | uuid | yes | FK | `employee.id` |
| created_at | timestamptz | no |  |  |

## emp_asset

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| kind | text | no |  |  |
| description | text | no |  |  |
| serial_no | text | yes |  |  |
| issued_on | date | no |  |  |
| value | numeric | no |  |  |
| returned_on | date | yes |  |  |
| condition | text | yes |  |  |
| recover | numeric | no |  |  |
| note | text | yes |  |  |

## employee

Made in `088_hr.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| gender | text | yes |  |  |
| dob | date | yes |  |  |
| doj | date | no |  |  |
| dol | date | yes |  |  |
| department | text | yes |  |  |
| designation | text | yes |  |  |
| branch_id | uuid | yes | FK | `branch.id` |
| manager_id | uuid | yes | FK | `employee.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| email | text | yes |  |  |
| phone | text | yes |  |  |
| pan | text | yes |  |  |
| aadhaar_last4 | text | yes |  |  |
| uan | text | yes |  |  |
| esic_no | text | yes |  |  |
| pf_on | bool | no |  |  |
| esi_on | bool | no |  |  |
| pt_state | bpchar | yes | FK | `state.code` |
| bank | jsonb | no |  |  |
| weekly_off | int4[] | no |  |  |
| cost_centre_id | uuid | yes | FK | `cost_centre.id` |
| note | text | yes |  |  |
| created_at | timestamptz | no |  |  |
| tax_regime | text | no |  |  |
| nps_pran | text | yes |  |  |
| nps_er_pct | numeric | no |  |  |
| nps_ee_pct | numeric | no |  |  |
| fixed_term | bool | no |  |  |
| shift_id | uuid | yes | FK | `shift.id` |
| device_id | text | yes |  |  |
| grade_id | uuid | yes | FK | `org_grade.id` |
| travel_grade | text | yes |  |  |

## employee_loan

Made in `092_loans_gratuity_nps.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| kind | text | no |  |  |
| amount | numeric | no |  |  |
| given_on | date | no |  |  |
| emi | numeric | no |  |  |
| start_month | text | no |  |  |
| interest_rate | numeric | no |  |  |
| skip_months | text[] | no |  |  |
| status | text | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## employee_skill

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| employee_id | uuid | no | PK | `employee.id` |
| skill_id | uuid | no | PK | `skill.id` |
| level | int4 | no |  |  |
| certified_till | date | yes |  |  |

## exit_case

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| employee_id | uuid | no | FK | `employee.id` |
| kind | text | no |  |  |
| resign_on | date | no |  |  |
| reason | text | yes |  |  |
| notice_days | int4 | no |  |  |
| last_day | date | no |  |  |
| buyout_days | int4 | no |  |  |
| status | text | no |  |  |
| interview | jsonb | yes |  |  |
| source | text | no |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## exit_clearance

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| exit_id | uuid | no | FK | `exit_case.id` |
| area | text | no |  |  |
| item | text | no |  |  |
| asset_id | uuid | yes | FK | `emp_asset.id` |
| status | text | no |  |  |
| note | text | yes |  |  |
| by_user | uuid | yes | FK | `app_user.id` |
| at | timestamptz | yes |  |  |

## exit_settlement

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| resign_date | date | no |  |  |
| last_day | date | no |  |  |
| reason | text | yes |  |  |
| notice_days | int4 | no |  |  |
| notice_served | int4 | no |  |  |
| lines | jsonb | no |  |  |
| slip | jsonb | yes |  |  |
| total | numeric | no |  |  |
| status | text | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| pay_voucher_id | uuid | yes | FK | `voucher.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## expense_claim

Made in `093_expense_claims.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| number | text | no |  |  |
| title | text | no |  |  |
| status | text | no |  |  |
| pay_mode | text | no |  |  |
| total | numeric | no |  |  |
| submitted_at | timestamptz | yes |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| reason | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| pay_voucher_id | uuid | yes | FK | `voucher.id` |
| pay_run_id | uuid | yes | FK | `payroll_run.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| trip_id | uuid | yes | FK | `trip.id` |
| advance_adjusted | numeric | no |  |  |
| adjust_voucher_id | uuid | yes | FK | `voucher.id` |

## expense_claim_line

Made in `093_expense_claims.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| claim_id | uuid | no | FK | `expense_claim.id` |
| line_no | int4 | no |  |  |
| date | date | no |  |  |
| ledger_id | uuid | no | FK | `ledger.id` |
| amount | numeric | no |  |  |
| bill_no | text | yes |  |  |
| note | text | yes |  |  |
| km | numeric | yes |  |  |
| vehicle | text | yes |  |  |
| over_policy | text | yes |  |  |
| allowance | bool | no |  |  |

## expense_receipt

Made in `093_expense_claims.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| claim_id | uuid | no | FK | `expense_claim.id` |
| line_no | int4 | no |  |  |
| name | text | no |  |  |
| mime | text | no |  |  |
| size | int4 | no |  |  |
| data | bytea | no |  |  |
| created_at | timestamptz | no |  |  |

## holiday

Made in `088_hr.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| date | date | no | PK |  |
| name | text | no |  |  |

## hr_letter

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| employee_id | uuid | no | FK | `employee.id` |
| template_id | uuid | yes | FK | `hr_letter_template.id` |
| kind | text | no |  |  |
| title | text | no |  |  |
| body | text | no |  |  |
| issued_on | date | no |  |  |
| issued_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## hr_letter_template

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| kind | text | no |  |  |
| title | text | no |  |  |
| body | text | no |  |  |

## job_opening

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| title | text | no |  |  |
| department | text | yes |  |  |
| openings | int4 | no |  |  |
| description | text | yes |  |  |
| status | text | no |  |  |
| created_at | timestamptz | no |  |  |

## leave_opening

Made in `088_hr.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| employee_id | uuid | no | PK | `employee.id` |
| leave_type_id | uuid | no | PK | `leave_type.id` |
| year_start | date | no | PK |  |
| days | numeric | no |  |  |

## leave_request

Made in `088_hr.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| leave_type_id | uuid | no | FK | `leave_type.id` |
| from_date | date | no |  |  |
| to_date | date | no |  |  |
| half_day | bool | no |  |  |
| days | numeric | no |  |  |
| reason | text | yes |  |  |
| status | text | no |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## leave_type

Made in `088_hr.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| paid | bool | no |  |  |
| yearly_days | numeric | no |  |  |
| carry_max | numeric | no |  |  |
| is_active | bool | no |  |  |

## onboarding_task

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| item | text | no |  |  |
| sort | int4 | no |  |  |
| done | bool | no |  |  |
| done_at | timestamptz | yes |  |  |
| note | text | yes |  |  |

## org_department

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| parent_id | uuid | yes | FK | `org_department.id` |
| head_id | uuid | yes | FK | `employee.id` |
| cost_centre_id | uuid | yes | FK | `cost_centre.id` |

## org_designation

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| grade_id | uuid | yes | FK | `org_grade.id` |

## org_grade

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| rank | int4 | no |  |  |
| min_ctc | numeric | yes |  |  |
| max_ctc | numeric | yes |  |  |
| notice_days | int4 | no |  |  |

## org_position

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| department_id | uuid | no | FK | `org_department.id` |
| designation_id | uuid | no | FK | `org_designation.id` |
| sanctioned | int4 | no |  |  |

## payroll_run

Made in `089_payroll.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| month | text | no |  |  |
| status | text | no |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| pay_voucher_id | uuid | yes | FK | `voucher.id` |
| totals | jsonb | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| posted_at | timestamptz | yes |  |  |

## payslip

Made in `089_payroll.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| run_id | uuid | no | FK | `payroll_run.id` |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| month_days | int4 | no |  |  |
| paid_days | numeric | no |  |  |
| lop_days | numeric | no |  |  |
| ot_hours | numeric | no |  |  |
| lines | jsonb | no |  |  |
| adjust | jsonb | no |  |  |
| gross | numeric | no |  |  |
| deductions | numeric | no |  |  |
| net | numeric | no |  |  |

## punch

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | PK | `employee.id` |
| at | timestamp | no | PK |  |
| import_id | uuid | yes | FK | `punch_import.id` |

## punch_import

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| file_name | text | yes |  |  |
| format | text | no |  |  |
| punches | int4 | no |  |  |
| new_punches | int4 | no |  |  |
| days | int4 | no |  |  |
| unknown | jsonb | no |  |  |
| from_date | date | yes |  |  |
| to_date | date | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## roster

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | PK | `employee.id` |
| date | date | no | PK |  |
| shift_id | uuid | yes | FK | `shift.id` |

## salary_component

Made in `089_payroll.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| kind | text | no |  |  |
| calc | text | no |  |  |
| prorate | bool | no |  |  |
| taxable | bool | no |  |  |
| pf_wage | bool | no |  |  |
| esi_wage | bool | no |  |  |
| ledger_id | uuid | yes | FK | `ledger.id` |
| sort | int4 | no |  |  |
| is_active | bool | no |  |  |

## salary_structure

Made in `089_payroll.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| from_date | date | no |  |  |
| lines | jsonb | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## shift

Made in `152_hrms.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| code | text | no |  |  |
| name | text | no |  |  |
| starts | time | no |  |  |
| ends | time | no |  |  |
| break_min | int4 | no |  |  |
| grace_min | int4 | no |  |  |
| full_hours | numeric | no |  |  |
| half_hours | numeric | no |  |  |
| ot_after_min | int4 | no |  |  |
| is_active | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## skill

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |

## statutory_payment

Made in `090_payroll_statutory.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| month | text | no |  |  |
| amount | numeric | no |  |  |
| ref_no | text | yes |  |  |
| voucher_id | uuid | yes | FK | `voucher.id` |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## tax_declaration

Made in `091_salary_tds.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| year_start | date | no |  |  |
| items | jsonb | no |  |  |
| updated_by | uuid | yes | FK | `app_user.id` |
| updated_at | timestamptz | no |  |  |

## training

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| number | text | no |  |  |
| title | text | no |  |  |
| kind | text | no |  |  |
| trainer | text | yes |  |  |
| starts_on | date | no |  |  |
| hours | numeric | no |  |  |
| cost | numeric | no |  |  |
| mandatory | bool | no |  |  |
| departments | text[] | no |  |  |
| valid_months | int4 | yes |  |  |
| skill_id | uuid | yes | FK | `skill.id` |
| skill_level | int4 | yes |  |  |
| status | text | no |  |  |
| created_at | timestamptz | no |  |  |

## training_seat

Made in `171_hrms_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| training_id | uuid | no | PK | `training.id` |
| employee_id | uuid | no | PK | `employee.id` |
| attended | bool | yes |  |  |
| score | numeric | yes |  |  |
| feedback | int4 | yes |  |  |

## travel_policy

Made in `403_travel.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| grade | text | no |  |  |
| da_per_day | numeric | no |  |  |
| hotel_per_night | numeric | no |  |  |
| rate_two | numeric | no |  |  |
| rate_four | numeric | no |  |  |
| modes | text[] | no |  |  |

## trip

Made in `403_travel.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | no | FK | `employee.id` |
| number | text | no |  |  |
| purpose | text | no |  |  |
| from_city | text | no |  |  |
| to_city | text | no |  |  |
| start_date | date | no |  |  |
| end_date | date | no |  |  |
| mode | text | no |  |  |
| est_cost | numeric | no |  |  |
| advance | numeric | no |  |  |
| advance_paid | numeric | no |  |  |
| advance_voucher_id | uuid | yes | FK | `voucher.id` |
| recover_amount | numeric | no |  |  |
| status | text | no |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| reason | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

<a id="er-staff-planning"></a>

# 17.2 Staff planning

```mermaid
erDiagram
  pln_member {
    uuid employee_id PK
    uuid company_id FK
  }
  pln_request {
    uuid id PK
    uuid company_id FK
    uuid shift_id FK
    uuid employee_id FK
    uuid to_employee FK
    uuid decided_by FK
  }
  pln_role {
    uuid id PK
    uuid company_id FK
  }
  pln_shift {
    uuid id PK
    uuid company_id FK
    uuid employee_id FK
    uuid role_id FK
    uuid template_id FK
    uuid hr_shift_id FK
    uuid created_by FK
  }
  pln_template {
    uuid id PK
    uuid company_id FK
    uuid role_id FK
    uuid employee_id FK
  }
  pln_request }o--|| pln_shift : "shift_id"
  pln_shift }o--|| pln_role : "role_id"
  pln_shift }o--|| pln_template : "template_id"
  pln_template }o--|| pln_role : "role_id"
```

Links to tables in other areas: `app_user`, `company`, `employee`, `shift`.

## pln_member

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| employee_id | uuid | no | PK | `employee.id` |
| company_id | uuid | no | FK | `company.id` |
| role_ids | uuid[] | no |  |  |
| cost_rate | numeric | yes |  |  |
| max_week_hours | numeric | no |  |  |
| active | bool | no |  |  |

## pln_request

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| shift_id | uuid | no | FK | `pln_shift.id` |
| employee_id | uuid | no | FK | `employee.id` |
| kind | text | no |  |  |
| to_employee | uuid | yes | FK | `employee.id` |
| note | text | yes |  |  |
| status | text | no |  |  |
| answer | text | yes |  |  |
| decided_by | uuid | yes | FK | `app_user.id` |
| decided_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## pln_role

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| color | text | no |  |  |
| active | bool | no |  |  |

## pln_shift

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| employee_id | uuid | yes | FK | `employee.id` |
| role_id | uuid | yes | FK | `pln_role.id` |
| starts | timestamptz | no |  |  |
| ends | timestamptz | no |  |  |
| break_min | int4 | no |  |  |
| work_kind | text | no |  |  |
| work_id | uuid | yes |  |  |
| work_label | text | yes |  |  |
| note | text | yes |  |  |
| status | text | no |  |  |
| template_id | uuid | yes | FK | `pln_template.id` |
| hr_shift_id | uuid | yes | FK | `shift.id` |
| published_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## pln_template

Made in `1400_appointments_planning.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| role_id | uuid | yes | FK | `pln_role.id` |
| dows | int4[] | no |  |  |
| starts | time | no |  |  |
| ends | time | no |  |  |
| break_min | int4 | no |  |  |
| need | int4 | no |  |  |
| work_kind | text | no |  |  |
| work_id | uuid | yes |  |  |
| work_label | text | yes |  |  |
| employee_id | uuid | yes | FK | `employee.id` |
| active | bool | no |  |  |

<a id="er-platform-services"></a>

# 18.1 Platform services

```mermaid
erDiagram
  access_profile {
    uuid id PK
    uuid tenant_id FK
    uuid created_by FK
  }
  addon_install {
    uuid id PK
    uuid company_id FK
    uuid installed_by FK
  }
  alert_snooze {
    uuid user_id PK
    uuid company_id PK
    text code PK
  }
  api_key {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
  }
  approval_delegate {
    uuid id PK
    uuid company_id FK
    uuid from_user FK
    uuid to_user FK
    uuid created_by FK
  }
  approval_request {
    uuid id PK
    uuid company_id FK
    uuid rule_id FK
    uuid requested_by FK
  }
  approval_rule {
    uuid id PK
    uuid company_id FK
    uuid approver_user_id FK
  }
  audit_seal {
    int8 id PK
  }
  company_backup {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  company_invite {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
    uuid role_id FK
    uuid invited_by FK
    uuid profile_id FK
  }
  company_module {
    uuid company_id PK
    text module_key PK
    uuid changed_by FK
  }
  compliance_done {
    uuid company_id PK
    text key PK
    uuid done_by FK
  }
  console_log {
    int8 id PK
    uuid admin_id FK
    uuid tenant_id FK
    uuid company_id FK
  }
  console_plan {
    text code PK
  }
  console_subscription {
    uuid id PK
    uuid tenant_id FK
    text plan_code FK
    uuid created_by FK
  }
  custom_field {
    uuid id PK
    uuid company_id FK
  }
  custom_value {
    uuid company_id FK
    uuid field_id PK
    uuid record_id PK
    uuid updated_by FK
  }
  demo_account {
    uuid id PK
    uuid tenant_id FK
    uuid source_company FK
    uuid created_by FK
  }
  import_run {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
  }
  import_voucher_map {
    uuid company_id PK
    text source PK
    text source_key PK
    uuid voucher_id FK
    uuid run_id FK
  }
  login_event {
    int8 id PK
    uuid user_id FK
  }
  report_view {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
  }
  saved_report {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  user_setting {
    uuid user_id PK
  }
  webhook {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  webhook_delivery {
    uuid id PK
    uuid webhook_id FK
  }
  approval_request }o--|| approval_rule : "rule_id"
  company_invite }o--|| access_profile : "profile_id"
  console_subscription }o--|| console_plan : "plan_code"
  custom_value }o--|| custom_field : "field_id"
  import_voucher_map }o--|| import_run : "run_id"
  webhook_delivery }o--|| webhook : "webhook_id"
```

Links to tables in other areas: `app_user`, `company`, `role`, `tenant`, `voucher`.

## access_profile

Made in `500_user_access.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| tenant_id | uuid | no | FK | `tenant.id` |
| name | text | no |  |  |
| description | text | yes |  |  |
| base_role | text | no |  |  |
| perms | jsonb | no |  |  |
| active | bool | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## addon_install

Made in `097_addons_invites.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| addon_key | text | no |  |  |
| name | text | no |  |  |
| version | text | no |  |  |
| source | text | no |  |  |
| manifest | jsonb | no |  |  |
| created | jsonb | no |  |  |
| installed_by | uuid | yes | FK | `app_user.id` |
| installed_at | timestamptz | no |  |  |

## alert_snooze

Made in `054_alert_snooze.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| user_id | uuid | no | PK | `app_user.id` |
| company_id | uuid | no | PK | `company.id` |
| code | text | no | PK |  |
| until | date | no |  |  |

## api_key

Made in `096_open_api.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| user_id | uuid | no | FK | `app_user.id` |
| name | text | no |  |  |
| prefix | text | no |  |  |
| token_hash | text | no |  |  |
| scope | text | no |  |  |
| last_used_at | timestamptz | yes |  |  |
| revoked_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |

## approval_delegate

Made in `401_approvals_more.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| from_user | uuid | no | FK | `app_user.id` |
| to_user | uuid | no | FK | `app_user.id` |
| from_date | date | no |  |  |
| to_date | date | no |  |  |
| note | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## approval_request

Made in `078_approvals.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| doc_type | text | no |  |  |
| doc_table | text | no |  |  |
| doc_id | uuid | no |  |  |
| number | text | yes |  |  |
| amount | numeric | no |  |  |
| rule_id | uuid | yes | FK | `approval_rule.id` |
| levels | int4 | no |  |  |
| reason | text | yes |  |  |
| steps | jsonb | no |  |  |
| status | text | no |  |  |
| requested_by | uuid | yes | FK | `app_user.id` |
| requested_at | timestamptz | no |  |  |
| decided_at | timestamptz | yes |  |  |
| escalated_at | timestamptz | yes |  |  |

## approval_rule

Made in `078_approvals.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| doc_type | text | no |  |  |
| min_amount | numeric | no |  |  |
| min_discount_pct | numeric | yes |  |  |
| approver_role | text | yes |  |  |
| approver_user_id | uuid | yes | FK | `app_user.id` |
| levels | int4 | no |  |  |
| is_active | bool | no |  |  |
| notes | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## audit_seal

Made in `405_audit_trail.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int8 | no | PK |  |
| company_id | uuid | no |  |  |
| from_id | int8 | no |  |  |
| upto_id | int8 | no |  |  |
| rows | int4 | no |  |  |
| prev_digest | bytea | yes |  |  |
| digest | bytea | no |  |  |
| made_at | timestamptz | no |  |  |

## company_backup

Made in `057_company_backup.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| rows | int4 | no |  |  |
| bytes | int4 | no |  |  |
| data | bytea | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## company_invite

Made in `097_addons_invites.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| user_id | uuid | no | FK | `app_user.id` |
| role_id | uuid | no | FK | `role.id` |
| invited_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| profile_id | uuid | yes | FK | `access_profile.id` |
| access_to | date | yes |  |  |

## company_module

Made in `900_console.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| module_key | text | no | PK |  |
| enabled | bool | no |  |  |
| changed_by | uuid | yes | FK | `app_user.id` |
| changed_at | timestamptz | no |  |  |

## compliance_done

Made in `053_compliance.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| key | text | no | PK |  |
| done_on | date | no |  |  |
| ref | text | yes |  |  |
| done_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## console_log

Made in `900_console.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int8 | no | PK |  |
| at | timestamptz | no |  |  |
| admin_id | uuid | yes | FK | `app_user.id` |
| admin_email | text | yes |  |  |
| action | text | no |  |  |
| tenant_id | uuid | yes | FK | `tenant.id` |
| company_id | uuid | yes | FK | `company.id` |
| detail | jsonb | yes |  |  |

## console_plan

Made in `900_console.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| code | text | no | PK |  |
| name | text | no |  |  |
| description | text | yes |  |  |
| modules | text[] | no |  |  |
| max_companies | int4 | yes |  |  |
| max_users | int4 | yes |  |  |
| trial_days | int4 | no |  |  |
| active | bool | no |  |  |
| sort | int4 | no |  |  |
| created_at | timestamptz | no |  |  |

## console_subscription

Made in `900_console.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| tenant_id | uuid | no | FK | `tenant.id` |
| plan_code | text | no | FK | `console_plan.code` |
| kind | text | no |  |  |
| status | text | no |  |  |
| starts_on | date | no |  |  |
| ends_on | date | yes |  |  |
| max_companies | int4 | yes |  |  |
| max_users | int4 | yes |  |  |
| notes | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| closed_at | timestamptz | yes |  |  |

## custom_field

Made in `079_custom_fields.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| entity | text | no |  |  |
| key | text | no |  |  |
| label | text | no |  |  |
| type | text | no |  |  |
| options | jsonb | no |  |  |
| required | bool | no |  |  |
| on_print | bool | no |  |  |
| sort | int4 | no |  |  |
| is_active | bool | no |  |  |

## custom_value

Made in `079_custom_fields.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | FK | `company.id` |
| field_id | uuid | no | PK | `custom_field.id` |
| record_id | uuid | no | PK |  |
| value | jsonb | no |  |  |
| updated_by | uuid | yes | FK | `app_user.id` |
| updated_at | timestamptz | no |  |  |

## demo_account

Made in `900_console.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| tenant_id | uuid | no | FK | `tenant.id` |
| source_company | uuid | yes | FK | `company.id` |
| prospect | text | no |  |  |
| email | citext | no |  |  |
| expires_on | date | no |  |  |
| last_reset_at | timestamptz | yes |  |  |
| resets | int4 | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## import_run

Made in `056_import_run.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| kind | text | no |  |  |
| file_name | text | yes |  |  |
| counts | jsonb | no |  |  |
| created_at | timestamptz | no |  |  |
| source | text | yes |  |  |
| detail | jsonb | yes |  |  |

## import_voucher_map

Made in `400_migration.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| source | text | no | PK |  |
| source_key | text | no | PK |  |
| voucher_id | uuid | no | FK | `voucher.id` |
| run_id | uuid | yes | FK | `import_run.id` |
| created_at | timestamptz | no |  |  |

## login_event

Made in `006_auth.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | int8 | no | PK |  |
| at | timestamptz | no |  |  |
| email | citext | no |  |  |
| user_id | uuid | yes | FK | `app_user.id` |
| ok | bool | no |  |  |
| reason | text | yes |  |  |
| ip | text | yes |  |  |

## report_view

Made in `055_report_view.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| user_id | uuid | no | FK | `app_user.id` |
| screen | text | no |  |  |
| name | text | no |  |  |
| params | jsonb | no |  |  |
| shared | bool | no |  |  |
| created_at | timestamptz | no |  |  |

## saved_report

Made in `095_report_builder.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| name | text | no |  |  |
| source | text | no |  |  |
| spec | jsonb | no |  |  |
| shared | bool | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## user_setting

Made in `500_user_access.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| user_id | uuid | no | PK | `app_user.id` |
| designation | text | yes |  |  |
| department | text | yes |  |  |
| employee_code | text | yes |  |  |
| language | text | no |  |  |
| home_code | text | yes |  |  |
| user_type | text | no |  |  |
| valid_from | date | yes |  |  |
| valid_to | date | yes |  |  |
| login_from | time | yes |  |  |
| login_to | time | yes |  |  |
| login_days | text | no |  |  |
| ip_allow | text | yes |  |  |
| must_change | bool | no |  |  |
| notes | text | yes |  |  |
| updated_at | timestamptz | no |  |  |

## webhook

Made in `096_open_api.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| url | text | no |  |  |
| events | text[] | no |  |  |
| secret | text | no |  |  |
| active | bool | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## webhook_delivery

Made in `096_open_api.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| webhook_id | uuid | no | FK | `webhook.id` |
| event | text | no |  |  |
| payload | jsonb | no |  |  |
| status | text | no |  |  |
| attempts | int4 | no |  |  |
| next_at | timestamptz | no |  |  |
| http_status | int4 | yes |  |  |
| error | text | yes |  |  |
| created_at | timestamptz | no |  |  |
| sent_at | timestamptz | yes |  |  |

<a id="er-editions"></a>

# 18.2 Editions

```mermaid
erDiagram
  client_request {
    uuid user_id PK
    text key PK
  }
  push_subscription {
    uuid id PK
    uuid user_id FK
    uuid company_id FK
  }
  sync_key {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  sync_snapshot {
    uuid id PK
    uuid key_id FK
    uuid company_id FK
  }
  sync_snapshot }o--|| sync_key : "key_id"
```

Links to tables in other areas: `app_user`, `company`.

## client_request

Made in `250_phone_app.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| user_id | uuid | no | PK | `app_user.id` |
| key | text | no | PK |  |
| method | text | no |  |  |
| url | text | no |  |  |
| status | int4 | yes |  |  |
| response | text | yes |  |  |
| created_at | timestamptz | no |  |  |

## push_subscription

Made in `250_phone_app.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| user_id | uuid | no | FK | `app_user.id` |
| company_id | uuid | yes | FK | `company.id` |
| endpoint | text | no |  |  |
| p256dh | text | no |  |  |
| auth | text | no |  |  |
| device | text | yes |  |  |
| created_at | timestamptz | no |  |  |
| last_ok | timestamptz | yes |  |  |
| fails | int4 | no |  |  |

## sync_key

Made in `087_sync.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| label | text | no |  |  |
| token_hash | text | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| revoked_at | timestamptz | yes |  |  |
| last_seen | timestamptz | yes |  |  |

## sync_snapshot

Made in `087_sync.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| key_id | uuid | no | FK | `sync_key.id` |
| company_id | uuid | no | FK | `company.id` |
| size | int4 | no |  |  |
| sha256 | text | no |  |  |
| data | bytea | no |  |  |
| source_name | text | yes |  |  |
| device | text | yes |  |  |
| made_at | timestamptz | yes |  |  |
| uploaded_at | timestamptz | no |  |  |

<a id="er-ai-and-smart-features"></a>

# 18.3 AI and smart features

```mermaid
erDiagram
  ai_draft {
    uuid id PK
    uuid company_id FK
    uuid party_ledger_id FK
    uuid created_by FK
    uuid posted_by FK
  }
  ai_question {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
  }
  ai_usage {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
  }
  benchmark_consent {
    uuid company_id PK
    uuid given_by FK
  }
  benchmark_pool {
    text key PK
  }
  gst_notice_draft {
    uuid id PK
    uuid company_id FK
    uuid notice_id FK
    uuid checked_by FK
    uuid created_by FK
  }
  gst_notice_paper {
    uuid id PK
    uuid company_id FK
    uuid notice_id FK
    uuid created_by FK
  }
  month_close {
    uuid id PK
    uuid company_id FK
    uuid closed_by FK
  }
  season_event {
    uuid id PK
    uuid company_id FK
  }
```

Links to tables in other areas: `app_user`, `company`, `gst_notice`, `ledger`.

## ai_draft

Made in `086_ai.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| kind | text | no |  |  |
| status | text | no |  |  |
| auto_posted | bool | no |  |  |
| source_name | text | yes |  |  |
| source_mime | text | yes |  |  |
| source_sha256 | text | yes |  |  |
| prompt | text | yes |  |  |
| read | jsonb | no |  |  |
| body | jsonb | no |  |  |
| problems | jsonb | no |  |  |
| party_ledger_id | uuid | yes | FK | `ledger.id` |
| voucher_ids | uuid[] | no |  |  |
| edited | bool | no |  |  |
| model | text | yes |  |  |
| input_tokens | int4 | no |  |  |
| output_tokens | int4 | no |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| posted_by | uuid | yes | FK | `app_user.id` |
| posted_at | timestamptz | yes |  |  |

## ai_question

Made in `086_ai.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| question | text | no |  |  |
| answer | text | yes |  |  |
| sources | jsonb | no |  |  |
| at | timestamptz | no |  |  |

## ai_usage

Made in `086_ai.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| user_id | uuid | yes | FK | `app_user.id` |
| feature | text | no |  |  |
| model | text | no |  |  |
| input_tokens | int4 | no |  |  |
| output_tokens | int4 | no |  |  |
| ok | bool | no |  |  |
| at | timestamptz | no |  |  |

## benchmark_consent

Made in `151_benchmarks.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| company_id | uuid | no | PK | `company.id` |
| given_by | uuid | yes | FK | `app_user.id` |
| given_at | timestamptz | no |  |  |

## benchmark_pool

Made in `151_benchmarks.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| key | text | no | PK |  |
| industry | text | no |  |  |
| band | text | no |  |  |
| fy | text | no |  |  |
| metrics | jsonb | no |  |  |
| updated_at | timestamptz | no |  |  |

## gst_notice_draft

Made in `099_notice_assistant.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| notice_id | uuid | no | FK | `gst_notice.id` |
| evidence | jsonb | no |  |  |
| draft | jsonb | no |  |  |
| reply | text | no |  |  |
| status | text | no |  |  |
| model | text | yes |  |  |
| checked_by | uuid | yes | FK | `app_user.id` |
| checked_at | timestamptz | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## gst_notice_paper

Made in `099_notice_assistant.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| notice_id | uuid | yes | FK | `gst_notice.id` |
| file_name | text | yes |  |  |
| mime | text | no |  |  |
| data | bytea | no |  |  |
| sha256 | text | no |  |  |
| read | jsonb | no |  |  |
| model | text | yes |  |  |
| created_by | uuid | yes | FK | `app_user.id` |
| created_at | timestamptz | no |  |  |

## month_close

Made in `150_month_close.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| month | text | no |  |  |
| status | text | no |  |  |
| actions | jsonb | no |  |  |
| memo | jsonb | yes |  |  |
| memo_model | text | yes |  |  |
| note | text | yes |  |  |
| closed_by | uuid | yes | FK | `app_user.id` |
| closed_at | timestamptz | yes |  |  |
| created_at | timestamptz | no |  |  |
| updated_at | timestamptz | no |  |  |

## season_event

Made in `081_season_events.sql`.

| Column | Type | Null | Key | Links to |
|---|---|---|---|---|
| id | uuid | no | PK |  |
| company_id | uuid | no | FK | `company.id` |
| key | text | no |  |  |
| name | text | no |  |  |
| kind | text | no |  |  |
| starts_on | date | no |  |  |
| ends_on | date | no |  |  |
| lead_days | int4 | no |  |  |
| uplift | numeric | yes |  |  |
| is_active | bool | no |  |  |

