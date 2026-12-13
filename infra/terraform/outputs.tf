output "url" {
  description = "Public URL of the load balancer"
  value       = local.public_url
}

output "api_repository_url" {
  description = "Push the API image here"
  value       = aws_ecr_repository.api.repository_url
}

output "web_repository_url" {
  description = "Push the web image here (build it with NEXT_PUBLIC_API_URL=<url>/api)"
  value       = aws_ecr_repository.web.repository_url
}
