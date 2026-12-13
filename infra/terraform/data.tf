# PostgreSQL on RDS, plus every secret the API needs, generated here and stored in Secrets Manager.
# No secret is ever written in a task definition, a file or an environment variable in plain text.

resource "random_password" "db" {
  length  = 32
  special = false
}

resource "random_password" "jwt" {
  length  = 64
  special = false
}

resource "random_password" "webhook" {
  length  = 64
  special = false
}

resource "aws_db_subnet_group" "main" {
  name       = "${var.project}-db"
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_instance" "main" {
  identifier                   = "${var.project}-db"
  engine                       = "postgres"
  engine_version               = "16"
  instance_class               = var.db_instance_class
  allocated_storage            = 20
  max_allocated_storage        = 100
  storage_encrypted            = true
  db_name                      = "wallet"
  username                     = "wallet"
  password                     = random_password.db.result
  db_subnet_group_name         = aws_db_subnet_group.main.name
  vpc_security_group_ids       = [aws_security_group.db.id]
  backup_retention_period      = 7
  performance_insights_enabled = true
  deletion_protection          = false
  skip_final_snapshot          = true
}
# For production: deletion_protection = true, skip_final_snapshot = false, multi_az = true.

resource "aws_secretsmanager_secret" "app" {
  name                    = "${var.project}/app"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "app" {
  secret_id = aws_secretsmanager_secret.app.id
  secret_string = jsonencode({
    DATABASE_URL   = "postgresql://wallet:${random_password.db.result}@${aws_db_instance.main.address}:5432/wallet?schema=public"
    JWT_SECRET     = random_password.jwt.result
    WEBHOOK_SECRET = random_password.webhook.result
  })
}
