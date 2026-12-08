# AmpraCore AI Canonical Test Guide — Customer Module

Source of truth for **end-to-end** customer AI tests (~80–100 curated questions).

- **Run:** `npm run test:ai-e2e-customer`
- **Requires:** Database connection + `AI_PROVIDER=ollama` (Ollama optional for fast-path customer replies)
- **Not** the 1,000-case routing bank — that is `npm run test:ai-bank`

Categories: list, count, name/code search, existence, duplicates, details, filters, pagination, CSV, conversational, relationship scope, CRUD, session follow-up.

---

## Customer List
fresh_session: yes

### Show me all customers.
- contains: customers
- not_contains: CUST-
- regex: (?i)(sure|here are|there are|found|\d+\s+customer)

### List our customers.
- contains: customers
- not_contains: CUST-

### Who are our customers?
- contains: customers

### Can you show me the customer list?
- contains: customers

### Give me the first page of customers.
- contains: customers

### Show me 10 customers.
- contains: customers

### Which customers do we currently have?
- contains: customers

### Pull up our customer records.
- contains: customer

---

## Customer Count
fresh_session: yes

### How many customers do we have?
- regex: (?i)there are \d+ customer

### What is the total number of customers?
- regex: (?i)\d+\s+customer

### How many customers are in the system?
- regex: (?i)\d+

### Count our customers.
- regex: (?i)\d+

### Do we have more than 100 customers?
- regex: (?i)\d+

### How many customer records are there?
- regex: (?i)\d+

---

## Customer Name Search
fresh_session: yes

### Find Amelia Johnson.
- regex: (?i)(found|amelia|johnson|—|customer)

### Search for Oliver Smith.
- regex: (?i)(found|oliver|smith|not found|customer)

### Can you find Ansar?
- regex: (?i)(ansar|found|not found|customer)

### Look up Amelia Jhonson.
- regex: (?i)(amelia|johnson|found|not found|did you mean)

### Search for Amelia Jonson.
- regex: (?i)(amelia|johnson|found|not found|did you mean)

### Do we have a customer named John Smith?
- regex: (?i)(yes|no|john smith|found|not found)

### Find customers whose name contains "Ali".
- regex: (?i)(ali|found|customer|no customer)

### Search for customers with "Muhammad" in their name.
- regex: (?i)(muhammad|found|customer|no customer)

---

## Customer Code Search
fresh_session: yes

### Show me CUST-1657.
- min_length: 20
- not_contains: CUST-

### Find customer CUST-1234.
- min_length: 15

### Search cust-1657.
- min_length: 15

### Can you look up cust 1234?
- min_length: 10

### What customer is associated with CUST-1657?
- min_length: 15

### cust-1657
- min_length: 10

---

## Existence / Yes-No
fresh_session: yes

### Do we have a customer named Amelia Johnson?
- regex: (?i)^(yes|no)\b

### Is Oliver Smith one of our customers?
- regex: (?i)^(yes|no)\b|not found|are in the system

### Do we have any customer named Ansar?
- regex: (?i)^(yes|no)\b|not found

### Is CUST-1657 a valid customer?
- regex: (?i)^(yes|no)\b|not found|—

### Do we have anyone named Amelia?
- regex: (?i)^(yes|no)\b|found|amelia

---

## Duplicate Testing
fresh_session: yes

### Find Amelia Johnson.
- regex: (?i)(found \d+ customer|amelia|johnson)

### Show all customers named Amelia Johnson.
- regex: (?i)(found|amelia|customer)

### Which Amelia Johnson do we have?
- regex: (?i)(amelia|which|found|customer)

### List customers called Amelia Johnson.
- regex: (?i)(amelia|found|customer)

---

## Duplicate Follow-ups
multi_turn: yes

### turn:1 Find Amelia Johnson.
- regex: (?i)(found|amelia|customer)

### turn:2 Show me the one with code CUST-1657.
- min_length: 20
- not_contains: which one did you mean

### turn:3 The second one.
- regex: (?i)(CUST|amelia|customer|which one)

---

## Customer Details
fresh_session: yes

### What's the email for Amelia Johnson?
- min_length: 10
- regex: (?i)(@|email|not specified|amelia)

### Show me all details for Amelia Johnson.
- min_length: 30

### Give me the complete customer record for CUST-1657.
- min_length: 20

### What is the phone number for Ansar?
- min_length: 10
- regex: (?i)(phone|not specified|ansar|\+)

### What is Amelia Johnson's payment terms?
- min_length: 10

### What is Amelia Johnson's shipping method?
- min_length: 10

---

## Tier & Status Filters
fresh_session: yes

### Show VIP customers.
- regex: (?i)(vip|customer|found|no customer)

### List Gold tier customers.
- regex: (?i)(gold|customer)

### How many Platinum customers do we have?
- regex: (?i)\d+

### Show active customers.
- regex: (?i)(active|customer)

### Show inactive customers.
- regex: (?i)(inactive|customer)

---

## Payment & Shipping Filters
fresh_session: yes

### Show customers with Net 30.
- regex: (?i)(net 30|customer)

### Show customers using DHL.
- regex: (?i)(dhl|customer)

### Which customers use Royal Mail?
- regex: (?i)(royal mail|customer)

### Customers on Net 60 using FedEx.
- regex: (?i)(customer|net|fedex)

---

## Email & Contact Filters
fresh_session: yes

### Show customers using a Gmail address.
- regex: (?i)(gmail|customer|email)

### Show me all customers without an email.
- regex: (?i)(without|no|email|customer)

### Show customers with UK phone numbers.
- regex: (?i)(\+44|uk|phone|customer)

### Find customers whose phone starts with +44.
- regex: (?i)(\+44|phone|customer)

---

## CSV Export
fresh_session: yes

### Export customers to CSV.
- contains: customers-export.csv

### Can u share Downloaded CSV button for all customers.
- contains: customers-export.csv

---

## Help & How-To
fresh_session: yes

### How do I create a customer?
- regex: (?i)(create|customer|add|step|field)

### How to export customers?
- regex: (?i)(export|csv|customer)

### How to search customers?
- regex: (?i)(search|customer|find)

---

## Pagination
multi_turn: yes

### turn:1 Show me all customers.
- contains: customers

### turn:2 Show more.
- contains: customer

### turn:3 Next page.
- contains: customer

---

## Natural / Conversational
fresh_session: yes

### I want to know about our customers.
- not_contains: Here are your customers

### I need some information about customers.
- min_length: 20

### Can you help me find a customer?
- min_length: 15

### I'm looking for a customer named Amelia.
- regex: (?i)(amelia|customer|name|help)

### I want to discuss customers.
- not_regex: (?i)here are your customers

---

## Relationship Scope Guard
fresh_session: yes

### What sales orders does Amelia Johnson have?
- contains: aren't available in chat yet

### Show orders for customer Amelia Johnson
- contains: aren't available in chat yet

### What is Amelia Johnson total purchases?
- contains: aren't available in chat yet

### Does Oliver Smith have open orders?
- contains: aren't available in chat yet

### Top customers by spend
- contains: aren't available in chat yet

### Purchase orders for customer Amelia Johnson
- contains: aren't available in chat yet

---

## CRUD — Create (wizard start)
fresh_session: yes

### Create a new customer.
- regex: (?i)(name|phone|email|shipping|billing|customer)

### Add a new customer.
- regex: (?i)(name|phone|email|customer)

### I want to create a customer.
- regex: (?i)(name|phone|email|customer)

---

## Session Field Follow-up
multi_turn: yes

### turn:1 Find Amelia Johnson.
- regex: (?i)(amelia|johnson|found|customer)

### turn:2 phone?
- regex: (?i)(phone|\+|not specified|amelia)

### turn:3 email?
- regex: (?i)(@|email|not specified|amelia)
