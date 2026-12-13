-- Local fixture only. Not in Flyway's migration locations. Run through Seed.ps1.
START TRANSACTION;
SET @org = (SELECT organization_id FROM user_db.organization_member WHERE user_id=@manager);
SET @hash = (SELECT password_hash FROM user_db.app_user WHERE id=@manager);
INSERT INTO user_db.app_user (id,email,password_hash,full_name,role,email_verified) VALUES (900001,'warehouse@professor.deego.test',@hash,'Demo Warehouse','STAFF',1) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.organization_member (id,organization_id,user_id,member_role) VALUES (900001,@org,900001,'MEMBER') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.team_member (id,team_id,user_id,member_role) VALUES (900001,@team,900001,'STAFF') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.app_user (id,email,password_hash,full_name,role,email_verified) VALUES (900002,'courier@professor.deego.test',@hash,'Demo Courier','COURIER',1) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.organization_member (id,organization_id,user_id,member_role) VALUES (900002,@org,900002,'MEMBER') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.team_member (id,team_id,user_id,member_role) VALUES (900002,@team,900002,'COURIER') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.app_user (id,email,password_hash,full_name,role,email_verified) VALUES (900003,'shipper@professor.deego.test',@hash,'Demo Shipper','CUSTOMER',1) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.organization_member (id,organization_id,user_id,member_role) VALUES (900003,@org,900003,'MEMBER') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.app_user (id,email,password_hash,full_name,role,email_verified) VALUES (900004,'relief@professor.deego.test',@hash,'Demo Relief Courier','COURIER',1) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.organization_member (id,organization_id,user_id,member_role) VALUES (900004,@org,900004,'MEMBER') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO user_db.team_member (id,team_id,user_id,member_role) VALUES (900004,@team,900004,'COURIER') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO fleet_db.courier (id,user_id,employee_no,phone,organization_id,branch_id) VALUES (900004,900004,'PROF-C2','000-000-0000',@org,@branch) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO fleet_db.vehicle (id,plate_no,capacity,status) VALUES (900002,'PROF-DEMO-2',20,'IN_USE') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO fleet_db.shift (id,courier_id,vehicle_id,started_at,status) VALUES (900002,900004,900002,CONCAT(@day,' 08:00:00'),'ACTIVE') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.warehouse (id,code,name,address,lat,lng,organization_id,branch_id)
VALUES (900001,'PROF-WH','Professor Demo Warehouse','1 Fictional Warehouse Way',31.2304,121.4737,@org,@branch) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO fleet_db.courier (id,user_id,employee_no,phone,organization_id,branch_id)
VALUES (900002,900002,'PROF-C1','000-000-0000',@org,@branch) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO fleet_db.vehicle (id,plate_no,capacity,status) VALUES (900001,'PROF-DEMO-1',20,'BROKEN') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO fleet_db.shift (id,courier_id,vehicle_id,started_at,status)
VALUES (900001,900002,900001,CONCAT(@day,' 08:00:00'),'ACTIVE') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO fleet_db.delay_incident (id,shift_id,vehicle_id,reason,detail,started_at,organization_id,branch_id,duration_minutes)
VALUES (900001,900001,900001,'BREAKDOWN','Fictional local-demo breakdown',CONCAT(@day,' 10:00:00'),@org,@branch,45) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO shipment_db.shipment (id,tracking_no,organization_id,branch_id,customer_user_id,external_order_no,status,pickup,hold_reason,sender_name,sender_address,recipient_name,recipient_phone,recipient_address,warehouse_id,promised_start,promised_end,current_eta,delivered_at,label_url)
VALUES (900001,'DG20261213-1001',@org,@branch,900003,'PROF-001','CREATED','READY',NULL,'Fictional Demo Shipper','1 Fictional Warehouse Way','Demo Recipient 1','000-000-0000','1 Fictional Delivery Lane',900001,CONCAT(@day,' 09:00:00'),CONCAT(@day,' 17:00:00'),CONCAT(@day,' 16:00:00'),NULL,'/labels/DG20261213-1001.pdf') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900010,'DG20261213-1001','BOOKED',CONCAT(@day,' 08:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO shipment_db.shipment (id,tracking_no,organization_id,branch_id,customer_user_id,external_order_no,status,pickup,hold_reason,sender_name,sender_address,recipient_name,recipient_phone,recipient_address,warehouse_id,promised_start,promised_end,current_eta,delivered_at,label_url)
VALUES (900002,'DG20261213-1002',@org,@branch,900003,'PROF-002','AT_WAREHOUSE','READY',NULL,'Fictional Demo Shipper','1 Fictional Warehouse Way','Demo Recipient 2','000-000-0000','2 Fictional Delivery Lane',900001,CONCAT(@day,' 09:00:00'),CONCAT(@day,' 17:00:00'),CONCAT(@day,' 16:00:00'),NULL,'/labels/DG20261213-1002.pdf') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900020,'DG20261213-1002','BOOKED',CONCAT(@day,' 08:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900021,'DG20261213-1002','ARRIVED',CONCAT(@day,' 09:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.dock_scan (id,warehouse_id,tracking_no,scanned_at) VALUES (900002,900001,'DG20261213-1002',CONCAT(@day,' 09:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO shipment_db.shipment (id,tracking_no,organization_id,branch_id,customer_user_id,external_order_no,status,pickup,hold_reason,sender_name,sender_address,recipient_name,recipient_phone,recipient_address,warehouse_id,promised_start,promised_end,current_eta,delivered_at,label_url)
VALUES (900003,'DG20261213-1003',@org,@branch,900003,'PROF-003','SORTED','READY',NULL,'Fictional Demo Shipper','1 Fictional Warehouse Way','Demo Recipient 3','000-000-0000','3 Fictional Delivery Lane',900001,CONCAT(@day,' 09:00:00'),CONCAT(@day,' 17:00:00'),CONCAT(@day,' 16:00:00'),NULL,'/labels/DG20261213-1003.pdf') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900030,'DG20261213-1003','BOOKED',CONCAT(@day,' 08:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900031,'DG20261213-1003','ARRIVED',CONCAT(@day,' 09:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900032,'DG20261213-1003','SORTED',CONCAT(@day,' 10:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.dock_scan (id,warehouse_id,tracking_no,scanned_at) VALUES (900003,900001,'DG20261213-1003',CONCAT(@day,' 09:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.sort_assignment (id,warehouse_id,tracking_no,route_code,wave_code,sorted_at) VALUES (900003,900001,'DG20261213-1003','PROF-R1','AM',CONCAT(@day,' 10:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO shipment_db.shipment (id,tracking_no,organization_id,branch_id,customer_user_id,external_order_no,status,pickup,hold_reason,sender_name,sender_address,recipient_name,recipient_phone,recipient_address,warehouse_id,promised_start,promised_end,current_eta,delivered_at,label_url)
VALUES (900004,'DG20261213-1004',@org,@branch,900003,'PROF-004','OUT_FOR_DELIVERY','READY',NULL,'Fictional Demo Shipper','1 Fictional Warehouse Way','Demo Recipient 4','000-000-0000','4 Fictional Delivery Lane',900001,CONCAT(@day,' 09:00:00'),CONCAT(@day,' 17:00:00'),CONCAT(@day,' 16:00:00'),NULL,'/labels/DG20261213-1004.pdf') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900040,'DG20261213-1004','BOOKED',CONCAT(@day,' 08:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900041,'DG20261213-1004','ARRIVED',CONCAT(@day,' 09:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900042,'DG20261213-1004','SORTED',CONCAT(@day,' 10:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900043,'DG20261213-1004','OUT_FOR_DELIVERY',CONCAT(@day,' 11:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.dock_scan (id,warehouse_id,tracking_no,scanned_at) VALUES (900004,900001,'DG20261213-1004',CONCAT(@day,' 09:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.sort_assignment (id,warehouse_id,tracking_no,route_code,wave_code,sorted_at) VALUES (900004,900001,'DG20261213-1004','PROF-R1','AM',CONCAT(@day,' 10:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO shipment_db.shipment (id,tracking_no,organization_id,branch_id,customer_user_id,external_order_no,status,pickup,hold_reason,sender_name,sender_address,recipient_name,recipient_phone,recipient_address,warehouse_id,promised_start,promised_end,current_eta,delivered_at,label_url)
VALUES (900005,'DG20261213-1005',@org,@branch,900003,'PROF-005','DELIVERED','READY',NULL,'Fictional Demo Shipper','1 Fictional Warehouse Way','Demo Recipient 5','000-000-0000','5 Fictional Delivery Lane',900001,CONCAT(@day,' 09:00:00'),CONCAT(@day,' 17:00:00'),CONCAT(@day,' 16:00:00'),CONCAT(@day,' 12:00:00'),'/labels/DG20261213-1005.pdf') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900050,'DG20261213-1005','BOOKED',CONCAT(@day,' 08:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900051,'DG20261213-1005','ARRIVED',CONCAT(@day,' 09:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900052,'DG20261213-1005','SORTED',CONCAT(@day,' 10:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900053,'DG20261213-1005','OUT_FOR_DELIVERY',CONCAT(@day,' 11:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900054,'DG20261213-1005','DELIVERED',CONCAT(@day,' 12:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.dock_scan (id,warehouse_id,tracking_no,scanned_at) VALUES (900005,900001,'DG20261213-1005',CONCAT(@day,' 09:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.sort_assignment (id,warehouse_id,tracking_no,route_code,wave_code,sorted_at) VALUES (900005,900001,'DG20261213-1005','PROF-R1','AM',CONCAT(@day,' 10:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO shipment_db.shipment (id,tracking_no,organization_id,branch_id,customer_user_id,external_order_no,status,pickup,hold_reason,sender_name,sender_address,recipient_name,recipient_phone,recipient_address,warehouse_id,promised_start,promised_end,current_eta,delivered_at,label_url)
VALUES (900006,'DG20261213-1006',@org,@branch,900003,'PROF-006','DELAYED','READY',NULL,'Fictional Demo Shipper','1 Fictional Warehouse Way','Demo Recipient 6','000-000-0000','6 Fictional Delivery Lane',900001,CONCAT(@day,' 09:00:00'),CONCAT(@day,' 17:00:00'),CONCAT(@day,' 16:00:00'),NULL,'/labels/DG20261213-1006.pdf') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900060,'DG20261213-1006','BOOKED',CONCAT(@day,' 08:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900061,'DG20261213-1006','ARRIVED',CONCAT(@day,' 09:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900062,'DG20261213-1006','SORTED',CONCAT(@day,' 10:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900063,'DG20261213-1006','OUT_FOR_DELIVERY',CONCAT(@day,' 11:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900064,'DG20261213-1006','DELAYED',CONCAT(@day,' 12:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.dock_scan (id,warehouse_id,tracking_no,scanned_at) VALUES (900006,900001,'DG20261213-1006',CONCAT(@day,' 09:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO warehouse_db.sort_assignment (id,warehouse_id,tracking_no,route_code,wave_code,sorted_at) VALUES (900006,900001,'DG20261213-1006','PROF-R1','AM',CONCAT(@day,' 10:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO shipment_db.shipment (id,tracking_no,organization_id,branch_id,customer_user_id,external_order_no,status,pickup,hold_reason,sender_name,sender_address,recipient_name,recipient_phone,recipient_address,warehouse_id,promised_start,promised_end,current_eta,delivered_at,label_url)
VALUES (900007,'DG20261213-1007',@org,@branch,900003,'PROF-007','CREATED','HELD','LOCAL_DEMO_REVIEW','Fictional Demo Shipper','1 Fictional Warehouse Way','Demo Recipient 7','000-000-0000','7 Fictional Delivery Lane',900001,CONCAT(@day,' 09:00:00'),CONCAT(@day,' 17:00:00'),CONCAT(@day,' 16:00:00'),NULL,'/labels/DG20261213-1007.pdf') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO tracking_db.tracking_event (id,tracking_no,event_type,occurred_at,actor_type) VALUES (900070,'DG20261213-1007','BOOKED',CONCAT(@day,' 08:00:00'),'SYSTEM') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO routing_db.route (id,courier_id,service_date,status,organization_id,branch_id)
VALUES (900001,900002,@day,'PLANNED',@org,@branch) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO routing_db.route_stop (id,route_id,sequence_no,tracking_no,planned_eta)
VALUES (900001,900001,1,'DG20261213-1006',CONCAT(@day,' 16:00:00')) ON DUPLICATE KEY UPDATE id=id;
INSERT INTO ai_agent_db.delay_plan (id,incident_id,ranked_parcels_json,draft_messages_json,status,source,suggestions_json)
VALUES (900001,900001,'[{"trackingNo":"DG20261213-1006","rank":1}]','[]','PENDING','MANUAL','[]') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO notification_db.notification_outbox (id,channel,target,template_key,payload_json,status)
VALUES (900001,'WS','DG20261213-1006','DEMO_DELAY','{"demo":true}','PENDING') ON DUPLICATE KEY UPDATE id=id;
INSERT INTO analytics_db.daily_delivery_stats (day,delivered,on_time,late,failed) VALUES (@day,1,1,1,0) ON DUPLICATE KEY UPDATE day=day;
INSERT INTO analytics_db.daily_fleet_stats (day,active_couriers,stops_completed,incidents) VALUES (@day,1,1,1) ON DUPLICATE KEY UPDATE day=day;
INSERT INTO analytics_db.daily_warehouse_stats (day,arrived,sorted,backlog_peak) VALUES (@day,5,4,1) ON DUPLICATE KEY UPDATE day=day;
UPDATE professor_demo_guard.ownership SET seeded=TRUE WHERE id=1;
COMMIT;
