-- User 1: Regular User
INSERT INTO users (username, password_hash, email, first_name, last_name, user_type, phone_number, address)
VALUES ('john_doe', 'hashed_password_1', 'john.doe@example.com', 'John', 'Doe', 'user', '123-456-7890', '123 Main St, Anytown');
select * from users;
-- User 2: Lawyer
INSERT INTO users (username, password_hash, email, first_name, last_name, user_type, phone_number, address)
VALUES ('jane_law', 'hashed_password_2', 'jane.lawyer@example.com', 'Jane', 'Law', 'lawyer', '987-654-3210', '456 Oak Ave, Lawville');

-- User 3: Admin
INSERT INTO users (username, password_hash, email, first_name, last_name, user_type, phone_number, address)
VALUES ('admin_user', 'admin_hash', 'admin@legalplatform.com', 'Admin', 'User', 'admin', '555-123-4567', '789 Admin Rd, ControlCity');

-- User 4: Another User
INSERT INTO users (username, password_hash, email, first_name, last_name, user_type, phone_number, address)
VALUES ('peter_client', 'hashed_password_4', 'peter.client@example.com', 'Peter', 'Client', 'user', '111-222-3333', '101 Pine Ln, Clientville');

-- User 5: Another Lawyer
INSERT INTO users (username, password_hash, email, first_name, last_name, user_type)
VALUES ('sarah_esq', 'hashed_password_5', 'sarah.law@example.com', 'Sarah', 'Esquire', 'lawyer');

-- Lawyer 1: Jane Law (referencing user_id from Users table)
INSERT INTO lawyers (user_id, specialization, bar_number, biography, rating, location, practice_areas, profile_picture_url, office_contact_number)
VALUES (6, 'Family Law', 'BAR12345', 'Experienced family lawyer...', 4.5, 'Lawville, State', 'Divorce, Child Custody', 'profile_jane.jpg', '555-999-1111');

-- Lawyer 2: Sarah Esquire (referencing user_id from Users table)
INSERT INTO lawyers (user_id, specialization, bar_number, biography, rating, location, practice_areas)
VALUES (7, 'Corporate Law', 'BAR67890', 'Expert in corporate litigation...', 4.8, 'Big City, State', 'Mergers, Acquisitions');

-- Lawyer 3: Another Lawyer (no rating yet)
INSERT INTO lawyers (user_id, specialization, bar_number, biography, location, practice_areas)
VALUES ((SELECT user_id FROM users WHERE username = 'jane_law'), 'Criminal Defense', 'BAR11441223', 'Passionate criminal defense attorney...', 'Small Town, State', 'DUI, Theft');

-- Lawyer 4: Lawyer with different practice areas
INSERT INTO lawyers (user_id, specialization, bar_number, rating, location, practice_areas)
VALUES ((SELECT user_id FROM users WHERE username = 'sarah_esq') , 'Real Estate Law', 'BAR44556', 3.9, 'Coastal City, State', 'Property Disputes, Leases');

-- Lawyer 5: Lawyer with minimal info
INSERT INTO lawyers (user_id, specialization, bar_number)
VALUES ((SELECT user_id FROM users WHERE username = 'admin_user'), 'Immigration Law', 'BAR77889');

-- Client 1: John Doe (referencing user_id from Users table)
INSERT INTO clients (user_id)
VALUES ((select user_id from users where username = 'john_doe'));

-- Client 2: Peter Client (referencing user_id from Users table)
INSERT INTO clients (user_id)
VALUES ((select user_id from users where username = 'peter_client'));

-- Client 3: Another client
INSERT INTO clients (user_id)
VALUES ((SELECT user_id FROM users WHERE username = 'john_doe') + 2);

-- Client 4: Yet another client
INSERT INTO clients (user_id)
VALUES ((SELECT user_id FROM users WHERE username = 'peter_client') + 1);

-- Client 5: A fifth client
INSERT INTO clients (user_id)
VALUES ((SELECT user_id FROM users WHERE username = 'jane_law') + 2); -- Even a user of type 'lawyer' can be a client in a different context.

-- Template 1: NDA
INSERT INTO legal_templates (title, description, file_path, category, keywords)
VALUES ('Non-Disclosure Agreement', 'Standard NDA template', '/templates/nda.docx', 'Business', 'NDA, confidentiality, agreement');

-- Template 2: Lease Agreement
INSERT INTO legal_templates (title, description, file_path, category, keywords)
VALUES ('Residential Lease Agreement', 'Template for renting residential property', '/templates/lease_residential.pdf', 'Real Estate', 'lease, rental, property, tenant');

-- Template 3: Employment Contract
INSERT INTO legal_templates (title, description, file_path, category, keywords)
VALUES ('Employment Contract', 'Standard employment contract template', '/templates/employment_contract.docx', 'Human Resources', 'employment, contract, job, employee');

-- Template 4: Power of Attorney
INSERT INTO legal_templates (title, description, file_path, category)
VALUES ('Power of Attorney', 'Template for granting power of attorney', '/templates/power_of_attorney.docx', 'Estate Planning');

-- Template 5: Simple Will
INSERT INTO legal_templates (title, description, file_path, category, keywords)
VALUES ('Simple Will', 'Basic will template', '/templates/simple_will.pdf', 'Estate Planning', 'will, estate, inheritance');

select * from clients;
select * from lawyers;
-- Case 1: John Doe vs. Landlord (client_id 1)
INSERT INTO cases (client_id, lawyer_id, title, description, status)
VALUES (7, 6, 'Eviction Dispute', 'Dispute with landlord over eviction notice.', 'Open');

-- Case 2: Peter Client - Business Formation (client_id 2)
INSERT INTO cases (client_id, lawyer_id, title, description, status)
VALUES (3, 10, 'LLC Formation', 'Setting up a Limited Liability Company.', 'In Progress');

-- Case 3: Another Client - Family Law (client_id 3)
INSERT INTO cases (client_id, lawyer_id, title, description, status)
VALUES (4, 11, 'Divorce Proceedings', 'Initiating divorce proceedings.', 'Open');

-- Case 4: John Doe - Car Accident (client_id 1)
INSERT INTO cases (client_id, title, description, status) -- No lawyer assigned yet
VALUES (2, 'Car Accident Claim', 'Claim for damages after a car accident.', 'Open');

-- Case 5: Peter Client - Contract Review (client_id 2)
INSERT INTO cases (client_id, lawyer_id, title, description, status)
VALUES (6, 12, 'Contract Review - Vendor Agreement', 'Reviewing a vendor agreement for business.', 'Closed');

select * from cases;
-- Task 1: Case 1 - Initial Consultation (case_id 1, user_id 1 - client)
INSERT INTO tasks (case_id, user_id, lawyer_id, title, description, due_date, status)
VALUES (3, 6, 10, 'Initial Consultation with Client', 'Schedule and conduct initial consultation with John Doe regarding eviction dispute.', '2024-01-15', 'Completed');

-- Task 2: Case 1 - Draft Complaint (case_id 1, user_id 2 - lawyer)
INSERT INTO tasks (case_id, user_id, lawyer_id, title, description, due_date, status)
VALUES (8, 6, 10, 'Draft Eviction Complaint', 'Draft the formal eviction complaint to be filed with the court.', '2024-01-22', 'Pending');

-- Task 3: Case 2 - File LLC paperwork (case_id 2, user_id 2 - lawyer)
INSERT INTO tasks (case_id, user_id, lawyer_id, title, description, due_date, status)
VALUES (9, 7, 11, 'File LLC Formation Documents', 'Prepare and file all necessary documents to form the LLC.', '2024-02-01', 'In Progress');

-- Task 4: Case 4 - Client to gather documents (case_id 4, user_id 1 - client)
INSERT INTO tasks (case_id, user_id, lawyer_id, title, description, due_date, status)
VALUES (12, 6, 12, 'Gather Accident Documents', 'Client to gather police report, photos, and insurance information for car accident claim.', '2024-01-18', 'Pending');

-- Task 5: Case 5 - Finalize Contract Review (case_id 5, user_id 2 - lawyer)
INSERT INTO tasks (case_id, user_id, lawyer_id, title, description, due_date, status)
VALUES (5, 2, 2, 'Finalize Vendor Agreement Review', 'Complete and send the final review report of the vendor agreement to client.', '2023-12-28', 'Completed');

-- Document 1: Case 1 - Eviction Notice (case_id 1, user_id 1 - client)
INSERT INTO documents (case_id, user_id, file_path, document_type)
VALUES (1, 1, '/documents/case1/eviction_notice.pdf', 'Evidence');

-- Document 2: Case 1 - Draft Complaint (case_id 1, template_id 1, user_id 2 - lawyer)
INSERT INTO documents (case_id, template_id, user_id, file_path, document_type)
VALUES (1, 1, 2, '/documents/case1/draft_complaint.docx', 'Pleading');

-- Document 3: Case 2 - LLC Articles of Organization (case_id 2, user_id 2 - lawyer)
INSERT INTO documents (case_id, user_id, file_path, document_type)
VALUES (2, 2, '/documents/case2/articles_of_org.pdf', 'Legal Filing');

-- Document 4: Case 4 - Police Report (case_id 4, user_id 1 - client)
INSERT INTO documents (case_id, user_id, file_path, document_type)
VALUES (4, 1, '/documents/case4/police_report.jpg', 'Evidence');

-- Document 5: Case 5 - Vendor Agreement Review Report (case_id 5, user_id 2 - lawyer)
INSERT INTO documents (case_id, user_id, file_path, document_type)
VALUES (5, 2, '/documents/case5/review_report.pdf', 'Report');

-- Payment 1: Case 1 - Initial Consultation Fee (case_id 1, client_id 1, lawyer_id 1)
INSERT INTO payments (case_id, client_id, lawyer_id, amount, payment_method, status)
VALUES (1, 1, 1, 150.00, 'Credit Card', 'Paid');

-- Payment 2: Case 2 - LLC Formation Fee (case_id 2, client_id 2, lawyer_id 2)
INSERT INTO payments (case_id, client_id, lawyer_id, amount, payment_method, status)
VALUES (2, 2, 2, 500.00, 'PayPal', 'Pending');

-- Payment 3: Case 3 - Retainer Fee (case_id 3, client_id 3, lawyer_id 1)
INSERT INTO payments (case_id, client_id, lawyer_id, amount, payment_method, status)
VALUES (3, 3, 1, 1000.00, 'Bank Transfer', 'Paid');

-- Payment 4: Case 1 - Filing Fee (case_id 1, client_id 1, lawyer_id 1)
INSERT INTO payments (case_id, client_id, lawyer_id, amount, payment_method, status)
VALUES (1, 1, 1, 75.00, 'Credit Card', 'Paid');

-- Payment 5: Case 4 - Consultation Fee (client_id 1, lawyer_id 1) - No case yet, lawyer assigned later
INSERT INTO payments (client_id, lawyer_id, amount, payment_method, status)
VALUES (1, 1, 100.00, 'Cash', 'Paid'); -- Case_id can be NULL if payment is not directly related to a case yet.

-- Message 1: John Doe to Jane Law
INSERT INTO chat_messages (sender_id, receiver_id, message_text)
VALUES (1, 2, 'Hi Jane, just following up on the eviction case.');

-- Message 2: Jane Law to John Doe
INSERT INTO chat_messages (sender_id, receiver_id, message_text)
VALUES (2, 1, 'Hello John, I have drafted the complaint and will send it to you for review shortly.');

-- Message 3: Peter Client to Sarah Esquire
INSERT INTO chat_messages (sender_id, receiver_id, message_text)
VALUES (4, 5, 'Sarah, can we schedule a call to discuss the LLC formation next week?');

-- Message 4: Sarah Esquire to Peter Client
INSERT INTO chat_messages (sender_id, receiver_id, message_text)
VALUES (5, 4, 'Yes Peter, I am available on Tuesday afternoon. Let me know if that works for you.');

-- Message 5: Admin User to Jane Law
INSERT INTO chat_messages (sender_id, receiver_id, message_text)
VALUES (3, 2, 'Jane, please update your profile with your bar number and specialization.');

-- Course 1: Introduction to Contract Law
INSERT INTO courses (title, description, instructor, content_url)
VALUES ('Introduction to Contract Law', 'A beginner-friendly course on the basics of contract law.', 'Professor Legal Expert', 'https://example.com/contract_law_intro');

-- Course 2: Family Law Essentials
INSERT INTO courses (title, description, instructor, content_url)
VALUES ('Family Law Essentials', 'Covers key concepts in family law, including divorce and custody.', 'Attorney Specialist', 'https://example.com/family_law_essentials');

-- Course 3: Corporate Law for Startups
INSERT INTO courses (title, description, instructor)
VALUES ('Corporate Law for Startups', 'Essential legal knowledge for startup founders.', 'LegalTech Guru');

-- Course 4: Real Estate Law Basics
INSERT INTO courses (title, description, instructor, content_url)
VALUES ('Real Estate Law Basics', 'An overview of real estate law principles.', 'Property Law Professor', 'https://example.com/real_estate_law_basics');

-- Course 5: Legal Ethics and Professionalism
INSERT INTO courses (title, description, instructor)
VALUES ('Legal Ethics and Professionalism', 'A course on ethical considerations for legal professionals.', 'Ethics Expert');

-- Enrollment 1: John Doe enrolls in Introduction to Contract Law
INSERT INTO user_courses (user_id, course_id)
VALUES (1, 1);

-- Enrollment 2: Jane Law enrolls in Legal Ethics and Professionalism
INSERT INTO user_courses (user_id, course_id)
VALUES (2, 5);

-- Enrollment 3: Peter Client enrolls in Real Estate Law Basics
INSERT INTO user_courses (user_id, course_id)
VALUES (4, 4);

-- Enrollment 4: John Doe enrolls in Real Estate Law Basics
INSERT INTO user_courses (user_id, course_id)
VALUES (1, 4);

-- Enrollment 5: Jane Law enrolls in Corporate Law for Startups
INSERT INTO user_courses (user_id, course_id)
VALUES (2, 3);


INSERT INTO hearings (case_id, date, time, details, location, status)
VALUES (3, '2024-01-30', '09:00', 'Initial hearing for eviction dispute.', 'Courtroom 3A', 'Pending');