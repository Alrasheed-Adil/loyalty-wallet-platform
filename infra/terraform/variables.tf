variable "project" {
  description = "Name prefix for every resource"
  type        = string
  default     = "loyalty-wallet"
}

variable "region" {
  description = "AWS region"
  type        = string
  default     = "me-central-1"
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC"
  type        = string
  default     = "10.20.0.0/16"
}

variable "api_image" {
  description = "Full image URI for the API, e.g. <account>.dkr.ecr.<region>.amazonaws.com/loyalty-wallet-api:<git-sha>"
  type        = string
}

variable "web_image" {
  description = "Full image URI for the web app"
  type        = string
}

variable "db_instance_class" {
  description = "RDS instance class"
  type        = string
  default     = "db.t4g.micro"
}

variable "desired_count" {
  description = "Tasks per service. Use 2 or more in production so one AZ can fail."
  type        = number
  default     = 1
}
